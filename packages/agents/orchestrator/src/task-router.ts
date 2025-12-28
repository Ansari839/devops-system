/**
 * Task Router
 *
 * Routes tasks to appropriate agents and manages task assignment.
 */

import { randomUUID } from 'crypto';
import type {
  Task,
  TaskType,
  TaskStatus,
  AgentType,
  Workflow,
  CreateWorkflowRequest,
  TaskDefinitionInput,
} from '@devops/core';
import { AGENT_CAPABILITIES, getLogger } from '@devops/core';
import {
  getAgentRegistry,
  getEventEmitter,
  createEvent,
  type TaskAssignedEvent,
} from '@devops/core';

const logger = getLogger().child({ component: 'TaskRouter' });

/** Task assignment result */
export interface TaskAssignment {
  success: boolean;
  taskId: string;
  agentId?: string;
  error?: string;
}

/** Task routing options */
export interface TaskRoutingOptions {
  /** Timeout for task execution in milliseconds */
  timeoutMs?: number;
  /** Maximum retries for transient failures */
  maxRetries?: number;
}

/**
 * Routes tasks to appropriate agents.
 */
export class TaskRouter {
  private tasks: Map<string, Task> = new Map();
  private tasksByWorkflow: Map<string, string[]> = new Map();
  private assignedTasks: Map<string, string> = new Map(); // taskId -> agentId

  /**
   * Create tasks from a workflow request.
   */
  createTasksFromRequest(
    workflowId: string,
    taskDefinitions: TaskDefinitionInput[],
    options: TaskRoutingOptions = {}
  ): Task[] {
    const tasks: Task[] = [];
    const taskIds: string[] = [];
    const now = new Date().toISOString();

    for (const def of taskDefinitions) {
      const taskId = randomUUID();
      taskIds.push(taskId);

      const task: Task = {
        id: taskId,
        workflowId,
        agent: def.agent as AgentType,
        type: def.type as TaskType,
        status: 'pending',
        inputs: def.inputs,
        outputs: null,
        requiresApproval: def.requiresApproval ?? false,
        approvalId: null,
        createdAt: now,
        startedAt: null,
        completedAt: null,
        durationMs: null,
        retryCount: 0,
        maxRetries: options.maxRetries ?? 3,
      };

      tasks.push(task);
      this.tasks.set(taskId, task);
    }

    this.tasksByWorkflow.set(workflowId, taskIds);

    logger.info(
      { workflowId, taskCount: tasks.length },
      'Created tasks from workflow request'
    );

    return tasks;
  }

  /**
   * Get a task by ID.
   */
  getTask(taskId: string): Task | undefined {
    return this.tasks.get(taskId);
  }

  /**
   * Get all tasks for a workflow.
   */
  getWorkflowTasks(workflowId: string): Task[] {
    const taskIds = this.tasksByWorkflow.get(workflowId);
    if (!taskIds) return [];

    return taskIds
      .map((id) => this.tasks.get(id))
      .filter((t): t is Task => t !== undefined);
  }

  /**
   * Get the next pending task for a workflow.
   */
  getNextTask(workflowId: string): Task | undefined {
    const tasks = this.getWorkflowTasks(workflowId);
    return tasks.find((t) => t.status === 'pending' || t.status === 'waiting');
  }

  /**
   * Find an agent that can handle a task type.
   */
  findAgentForTask(taskType: TaskType): AgentType | undefined {
    for (const [agentType, capabilities] of Object.entries(AGENT_CAPABILITIES)) {
      if (capabilities.includes(taskType)) {
        return agentType as AgentType;
      }
    }
    return undefined;
  }

  /**
   * Assign a task to an agent.
   */
  async assignTask(taskId: string, options: TaskRoutingOptions = {}): Promise<TaskAssignment> {
    const task = this.tasks.get(taskId);
    if (!task) {
      return { success: false, taskId, error: 'Task not found' };
    }

    if (task.status !== 'pending') {
      return { success: false, taskId, error: `Task is not pending (status: ${task.status})` };
    }

    // Find an available agent
    const registry = getAgentRegistry();
    const agent = registry.findAvailable(task.type);

    if (!agent) {
      logger.warn({ taskId, taskType: task.type }, 'No available agent for task');
      return { success: false, taskId, error: 'No available agent' };
    }

    // Assign task
    this.assignedTasks.set(taskId, agent.id);

    // Emit task assigned event
    const eventEmitter = getEventEmitter();
    const event = createEvent<TaskAssignedEvent>('task.assigned', 'orchestrator', {
      taskId,
      workflowId: task.workflowId,
      agent: task.agent,
      taskType: task.type,
      inputs: task.inputs,
      timeout: options.timeoutMs,
      retryPolicy: {
        maxRetries: task.maxRetries,
        backoffMs: [1000, 2000, 4000],
      },
    });

    await eventEmitter.emit(event);

    logger.info(
      { taskId, agentId: agent.id, taskType: task.type },
      'Task assigned to agent'
    );

    return { success: true, taskId, agentId: agent.id };
  }

  /**
   * Update task status.
   */
  updateTaskStatus(
    taskId: string,
    status: TaskStatus,
    updates: Partial<Task> = {}
  ): Task | undefined {
    const task = this.tasks.get(taskId);
    if (!task) return undefined;

    task.status = status;

    if (status === 'running' && !task.startedAt) {
      task.startedAt = new Date().toISOString();
    }

    if (status === 'success' || status === 'failure' || status === 'skipped') {
      task.completedAt = new Date().toISOString();
      if (task.startedAt) {
        task.durationMs =
          new Date(task.completedAt).getTime() - new Date(task.startedAt).getTime();
      }
    }

    // Apply additional updates
    Object.assign(task, updates);

    logger.debug({ taskId, status }, 'Task status updated');

    return task;
  }

  /**
   * Mark a task as waiting for approval.
   */
  setTaskWaiting(taskId: string, approvalId: string): Task | undefined {
    return this.updateTaskStatus(taskId, 'waiting', { approvalId });
  }

  /**
   * Retry a failed task.
   */
  retryTask(taskId: string): { canRetry: boolean; task?: Task } {
    const task = this.tasks.get(taskId);
    if (!task) {
      return { canRetry: false };
    }

    if (task.status !== 'failure') {
      return { canRetry: false };
    }

    if (task.retryCount >= task.maxRetries) {
      return { canRetry: false };
    }

    task.status = 'pending';
    task.retryCount++;
    task.startedAt = null;
    task.completedAt = null;
    task.durationMs = null;
    task.outputs = null;

    logger.info({ taskId, retryCount: task.retryCount }, 'Task scheduled for retry');

    return { canRetry: true, task };
  }

  /**
   * Skip remaining tasks in a workflow.
   */
  skipRemainingTasks(workflowId: string): number {
    const tasks = this.getWorkflowTasks(workflowId);
    let skipped = 0;

    for (const task of tasks) {
      if (task.status === 'pending' || task.status === 'waiting') {
        task.status = 'skipped';
        task.completedAt = new Date().toISOString();
        skipped++;
      }
    }

    logger.info({ workflowId, skippedCount: skipped }, 'Remaining tasks skipped');

    return skipped;
  }

  /**
   * Check if all tasks in a workflow are complete.
   */
  areAllTasksComplete(workflowId: string): boolean {
    const tasks = this.getWorkflowTasks(workflowId);
    return tasks.every((t) => ['success', 'failure', 'skipped'].includes(t.status));
  }

  /**
   * Check if all tasks succeeded.
   */
  allTasksSucceeded(workflowId: string): boolean {
    const tasks = this.getWorkflowTasks(workflowId);
    return tasks.every((t) => t.status === 'success');
  }

  /**
   * Get task statistics for a workflow.
   */
  getTaskStats(workflowId: string): {
    total: number;
    pending: number;
    waiting: number;
    running: number;
    success: number;
    failure: number;
    skipped: number;
  } {
    const tasks = this.getWorkflowTasks(workflowId);
    return {
      total: tasks.length,
      pending: tasks.filter((t) => t.status === 'pending').length,
      waiting: tasks.filter((t) => t.status === 'waiting').length,
      running: tasks.filter((t) => t.status === 'running').length,
      success: tasks.filter((t) => t.status === 'success').length,
      failure: tasks.filter((t) => t.status === 'failure').length,
      skipped: tasks.filter((t) => t.status === 'skipped').length,
    };
  }

  /**
   * Load tasks from state.
   */
  loadTasks(tasks: Record<string, Task>): void {
    this.tasks.clear();
    this.tasksByWorkflow.clear();

    for (const [id, task] of Object.entries(tasks)) {
      this.tasks.set(id, task);

      if (!this.tasksByWorkflow.has(task.workflowId)) {
        this.tasksByWorkflow.set(task.workflowId, []);
      }
      this.tasksByWorkflow.get(task.workflowId)!.push(id);
    }
  }

  /**
   * Export all tasks.
   */
  exportTasks(): Record<string, Task> {
    const result: Record<string, Task> = {};
    for (const [id, task] of this.tasks) {
      result[id] = task;
    }
    return result;
  }
}
