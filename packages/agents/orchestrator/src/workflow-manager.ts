/**
 * Workflow Manager
 *
 * Manages workflow lifecycle, creation, and execution coordination.
 */

import { randomUUID } from 'crypto';
import type {
  Workflow,
  CreateWorkflowRequest,
  WorkflowStatus,
  WorkflowError,
  Task,
  Environment,
  Report,
} from '@devops/core';
import { getLogger, getEventEmitter, createEvent } from '@devops/core';
import type { WorkflowStateChangedEvent } from '@devops/core';
import { TaskRouter } from './task-router.js';
import { ApprovalManager } from './approval-manager.js';
import {
  startWorkflow,
  pauseWorkflow,
  resumeWorkflow,
  completeWorkflow,
  failWorkflow,
  abortWorkflow,
} from './workflow-state-machine.js';
import { getValidationHandler, type ValidationHandler } from './validation-handler.js';

const logger = getLogger().child({ component: 'WorkflowManager' });

/** Workflow creation result */
export interface WorkflowCreationResult {
  success: boolean;
  workflow?: Workflow;
  tasks?: Task[];
  error?: string;
}

/** Workflow execution options */
export interface WorkflowExecutionOptions {
  /** Auto-start after creation */
  autoStart?: boolean;
  /** Skip approval gates (for sandbox) */
  skipApprovals?: boolean;
}

/** Validation options for workflow manager */
export interface WorkflowValidationOptions {
  /** Whether to validate task reports */
  validateReports?: boolean;
  /** Whether to pause on validation failure */
  pauseOnValidationFailure?: boolean;
}

const DEFAULT_VALIDATION_OPTIONS: Required<WorkflowValidationOptions> = {
  validateReports: true,
  pauseOnValidationFailure: true,
};

/**
 * Manages workflow lifecycle.
 */
export class WorkflowManager {
  private workflows: Map<string, Workflow> = new Map();
  private taskRouter: TaskRouter;
  private approvalManager: ApprovalManager;
  private validationHandler: ValidationHandler;
  private validationOptions: Required<WorkflowValidationOptions>;

  constructor(validationOptions: WorkflowValidationOptions = {}) {
    this.taskRouter = new TaskRouter();
    this.approvalManager = new ApprovalManager();
    this.validationHandler = getValidationHandler();
    this.validationOptions = { ...DEFAULT_VALIDATION_OPTIONS, ...validationOptions };
  }

  /**
   * Create a new workflow.
   */
  createWorkflow(
    request: CreateWorkflowRequest,
    userId: string
  ): WorkflowCreationResult {
    const workflowId = randomUUID();
    const now = new Date().toISOString();

    // Validate request
    if (!request.name || request.name.trim() === '') {
      return { success: false, error: 'Workflow name is required' };
    }

    if (!request.tasks || request.tasks.length === 0) {
      return { success: false, error: 'At least one task is required' };
    }

    // Create tasks
    const tasks = this.taskRouter.createTasksFromRequest(workflowId, request.tasks);
    const taskIds = tasks.map((t) => t.id);

    // Create workflow
    const workflow: Workflow = {
      id: workflowId,
      name: request.name,
      status: 'pending',
      environment: request.environment,
      tasks: taskIds,
      approvals: [],
      currentTask: null,
      initiatedBy: userId,
      startedAt: now,
      completedAt: null,
      error: null,
      branch: request.branch ?? 'main',
      metadata: request.metadata ?? {},
    };

    this.workflows.set(workflowId, workflow);

    logger.info(
      { workflowId, name: request.name, environment: request.environment, taskCount: tasks.length },
      'Workflow created'
    );

    return { success: true, workflow, tasks };
  }

  /**
   * Get a workflow by ID.
   */
  getWorkflow(workflowId: string): Workflow | undefined {
    return this.workflows.get(workflowId);
  }

  /**
   * Get all workflows.
   */
  getAllWorkflows(): Workflow[] {
    return Array.from(this.workflows.values());
  }

  /**
   * Get workflows by status.
   */
  getWorkflowsByStatus(status: WorkflowStatus): Workflow[] {
    return this.getAllWorkflows().filter((w) => w.status === status);
  }

  /**
   * Get workflows by environment.
   */
  getWorkflowsByEnvironment(environment: Environment): Workflow[] {
    return this.getAllWorkflows().filter((w) => w.environment === environment);
  }

  /**
   * Start a pending workflow.
   */
  async start(workflowId: string): Promise<{ success: boolean; error?: string }> {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      return { success: false, error: 'Workflow not found' };
    }

    const tasks = this.taskRouter.getWorkflowTasks(workflowId);
    if (tasks.length === 0) {
      return { success: false, error: 'Workflow has no tasks' };
    }

    // Transition to running
    const result = startWorkflow(workflow, tasks[0].id);
    if (!result.success) {
      return { success: false, error: result.error };
    }

    // Emit state change event
    await this.emitStateChange(workflow, result.previousStatus);

    logger.info({ workflowId }, 'Workflow started');

    // Start first task
    await this.executeNextTask(workflowId);

    return { success: true };
  }

  /**
   * Pause a running workflow.
   */
  async pause(workflowId: string, error?: WorkflowError): Promise<{ success: boolean; error?: string }> {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      return { success: false, error: 'Workflow not found' };
    }

    const result = pauseWorkflow(workflow, error);
    if (!result.success) {
      return { success: false, error: result.error };
    }

    await this.emitStateChange(workflow, result.previousStatus);

    logger.info({ workflowId }, 'Workflow paused');

    return { success: true };
  }

  /**
   * Resume a paused workflow.
   */
  async resume(workflowId: string, userId: string): Promise<{ success: boolean; error?: string }> {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      return { success: false, error: 'Workflow not found' };
    }

    const result = resumeWorkflow(workflow);
    if (!result.success) {
      return { success: false, error: result.error };
    }

    await this.emitStateChange(workflow, result.previousStatus);

    logger.info({ workflowId, resumedBy: userId }, 'Workflow resumed');

    // Continue execution
    await this.executeNextTask(workflowId);

    return { success: true };
  }

  /**
   * Abort a workflow.
   */
  async abort(workflowId: string, reason: string): Promise<{ success: boolean; error?: string }> {
    const workflow = this.workflows.get(workflowId);
    if (!workflow) {
      return { success: false, error: 'Workflow not found' };
    }

    const result = abortWorkflow(workflow);
    if (!result.success) {
      return { success: false, error: result.error };
    }

    // Skip remaining tasks
    this.taskRouter.skipRemainingTasks(workflowId);

    await this.emitStateChange(workflow, result.previousStatus);

    logger.info({ workflowId, reason }, 'Workflow aborted');

    return { success: true };
  }

  /**
   * Execute the next pending task in a workflow.
   */
  async executeNextTask(workflowId: string): Promise<void> {
    const workflow = this.workflows.get(workflowId);
    if (!workflow || workflow.status !== 'running') {
      return;
    }

    const nextTask = this.taskRouter.getNextTask(workflowId);
    if (!nextTask) {
      // All tasks complete
      if (this.taskRouter.allTasksSucceeded(workflowId)) {
        const result = completeWorkflow(workflow);
        if (result.success) {
          await this.emitStateChange(workflow, result.previousStatus);
          logger.info({ workflowId }, 'Workflow completed');
        }
      }
      return;
    }

    workflow.currentTask = nextTask.id;

    // Check if task requires approval
    if (this.approvalManager.taskRequiresApproval(nextTask, workflow.environment)) {
      const gateType = this.approvalManager.getGateTypeForTask(nextTask, workflow.environment);

      const approval = this.approvalManager.createApprovalRequest({
        workflowId,
        taskId: nextTask.id,
        gateType,
      });

      nextTask.approvalId = approval.id;
      workflow.approvals.push(approval.id);

      // Set task to waiting
      this.taskRouter.setTaskWaiting(nextTask.id, approval.id);

      // Pause workflow
      await this.pause(workflowId);

      logger.info(
        { workflowId, taskId: nextTask.id, approvalId: approval.id },
        'Workflow paused for approval'
      );
      return;
    }

    // Assign task to agent
    const assignment = await this.taskRouter.assignTask(nextTask.id);
    if (!assignment.success) {
      logger.warn(
        { workflowId, taskId: nextTask.id, error: assignment.error },
        'Failed to assign task'
      );
    }
  }

  /**
   * Handle task completion.
   */
  async onTaskCompleted(
    taskId: string,
    status: 'success' | 'failure',
    outputs: Record<string, unknown>,
    report?: Report
  ): Promise<void> {
    const task = this.taskRouter.getTask(taskId);
    if (!task) return;

    const workflow = this.workflows.get(task.workflowId);
    if (!workflow) return;

    // Update task
    this.taskRouter.updateTaskStatus(taskId, status, { outputs });

    if (status === 'failure') {
      // Check retry
      const retry = this.taskRouter.retryTask(taskId);
      if (retry.canRetry) {
        logger.info({ taskId, retryCount: retry.task?.retryCount }, 'Retrying failed task');
        await this.taskRouter.assignTask(taskId);
        return;
      }

      // Pause workflow on non-retryable failure
      const error: WorkflowError = {
        code: 'TASK_FAILED',
        message: `Task ${task.type} failed`,
        taskId,
        timestamp: new Date().toISOString(),
        recoverable: true,
      };

      await this.pause(task.workflowId, error);
      return;
    }

    // Validate report if provided and validation is enabled
    if (report && this.validationOptions.validateReports) {
      const validationPassed = await this.validateTaskReport(workflow, task, report);
      if (!validationPassed && this.validationOptions.pauseOnValidationFailure) {
        // Workflow was paused by validation handler
        return;
      }
    }

    // Execute next task
    await this.executeNextTask(task.workflowId);
  }

  /**
   * Validate a task report.
   * Returns true if validation passed, false if failed.
   */
  private async validateTaskReport(
    workflow: Workflow,
    task: Task,
    report: Report
  ): Promise<boolean> {
    try {
      // Import validator dynamically to avoid circular dependency
      const { getReportValidator } = await import('@devops/agent-validator');
      const reportValidator = getReportValidator();

      const result = reportValidator.validateFull(report);

      if (!result.valid) {
        logger.warn(
          {
            workflowId: workflow.id,
            taskId: task.id,
            errorCount: result.errorCount,
          },
          'Report validation failed'
        );

        // Use validation handler to pause workflow and notify
        await this.validationHandler.handleReportValidationFailure(
          workflow,
          task,
          report,
          result.errors
        );

        return false;
      }

      logger.debug(
        { workflowId: workflow.id, taskId: task.id },
        'Report validation passed'
      );

      return true;
    } catch (error) {
      logger.error(
        { error, workflowId: workflow.id, taskId: task.id },
        'Error during report validation'
      );
      // Don't fail the workflow for validation errors - just log and continue
      return true;
    }
  }

  /**
   * Handle approval decision.
   */
  async onApprovalDecision(
    approvalId: string,
    decision: 'approve' | 'reject',
    userId: string,
    comments?: string
  ): Promise<void> {
    const result = this.approvalManager.processDecision({
      approvalId,
      decision,
      decidedBy: userId,
      comments,
    });

    if (!result.success || !result.approval) {
      return;
    }

    const task = this.taskRouter.getTask(result.approval.taskId);
    if (!task) return;

    const workflow = this.workflows.get(task.workflowId);
    if (!workflow) return;

    if (decision === 'approve') {
      // Resume task
      this.taskRouter.updateTaskStatus(task.id, 'pending');

      // Resume workflow
      await this.resume(task.workflowId, userId);
    } else {
      // Reject - abort workflow
      await this.abort(task.workflowId, comments ?? 'Approval rejected');
    }
  }

  /**
   * Emit workflow state change event.
   */
  private async emitStateChange(
    workflow: Workflow,
    previousStatus: WorkflowStatus
  ): Promise<void> {
    const eventEmitter = getEventEmitter();
    const event = createEvent<WorkflowStateChangedEvent>(
      'workflow.state_changed',
      'orchestrator',
      {
        workflowId: workflow.id,
        previousStatus,
        newStatus: workflow.status,
      },
      workflow.id
    );
    await eventEmitter.emit(event);
  }

  /**
   * Get task router.
   */
  getTaskRouter(): TaskRouter {
    return this.taskRouter;
  }

  /**
   * Get approval manager.
   */
  getApprovalManager(): ApprovalManager {
    return this.approvalManager;
  }

  /**
   * Get validation handler.
   */
  getValidationHandler(): ValidationHandler {
    return this.validationHandler;
  }

  /**
   * Load workflows from state.
   */
  loadWorkflows(workflows: Record<string, Workflow>): void {
    this.workflows.clear();
    for (const [id, workflow] of Object.entries(workflows)) {
      this.workflows.set(id, workflow);
    }
  }

  /**
   * Export all workflows.
   */
  exportWorkflows(): Record<string, Workflow> {
    const result: Record<string, Workflow> = {};
    for (const [id, workflow] of this.workflows) {
      result[id] = workflow;
    }
    return result;
  }
}
