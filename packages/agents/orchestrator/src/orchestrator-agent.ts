/**
 * Orchestrator Agent
 *
 * Central coordination agent that manages workflow execution,
 * task routing, and approval gates.
 */

import type { AgentType, Task, State } from '@devops/core';
import {
  BaseAgent,
  type TaskContext,
  type TaskResult,
  getEventEmitter,
  getStateManager,
  getLogger,
} from '@devops/core';
import type { TaskCompletedEvent, TaskFailedEvent, ApprovalDecidedEvent } from '@devops/core';
import { WorkflowManager } from './workflow-manager.js';

const logger = getLogger().child({ component: 'OrchestratorAgent' });

/**
 * Orchestrator Agent - the central hub for all agent communication.
 *
 * Responsibilities:
 * - Workflow lifecycle management
 * - Task routing to appropriate agents
 * - Approval gate management
 * - State persistence coordination
 * - Event routing between agents
 */
export class OrchestratorAgent extends BaseAgent {
  readonly type: AgentType = 'orchestrator';

  private workflowManager: WorkflowManager;
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({
      taskTimeoutMs: 600000, // 10 minutes for orchestration tasks
      maxConcurrency: 10,
    });
    this.workflowManager = new WorkflowManager();
  }

  /**
   * Initialize the orchestrator.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Orchestrator Agent');

    // Load state
    await this.loadState();

    // Subscribe to events
    this.subscribeToEvents();

    logger.info('Orchestrator Agent initialized');
  }

  /**
   * Stop the orchestrator.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Orchestrator Agent');

    // Unsubscribe from events
    for (const unsubscribe of this.unsubscribers) {
      unsubscribe();
    }
    this.unsubscribers = [];

    // Save state
    await this.saveState();

    logger.info('Orchestrator Agent stopped');
  }

  /**
   * Execute an orchestration task.
   */
  protected async execute(_context: TaskContext): Promise<TaskResult> {
    // Orchestrator doesn't execute tasks directly
    // It coordinates other agents
    return {
      status: 'success',
      outputs: { message: 'Orchestrator task completed' },
    };
  }

  /**
   * Load state from disk.
   */
  private async loadState(): Promise<void> {
    try {
      const stateManager = getStateManager();
      await stateManager.initialize();
      const state = stateManager.getState();

      // Load into managers
      this.workflowManager.loadWorkflows(state.workflows);
      this.workflowManager.getTaskRouter().loadTasks(state.tasks);
      this.workflowManager.getApprovalManager().loadApprovals(state.approvals);

      logger.info(
        {
          workflows: Object.keys(state.workflows).length,
          tasks: Object.keys(state.tasks).length,
          approvals: Object.keys(state.approvals).length,
        },
        'State loaded'
      );
    } catch (error) {
      logger.error({ error }, 'Failed to load state');
    }
  }

  /**
   * Save state to disk.
   */
  private async saveState(): Promise<void> {
    try {
      const stateManager = getStateManager();
      const state = stateManager.getState();

      // Export from managers
      state.workflows = this.workflowManager.exportWorkflows();
      state.tasks = this.workflowManager.getTaskRouter().exportTasks();
      state.approvals = this.workflowManager.getApprovalManager().exportApprovals();

      await stateManager.save();

      logger.debug('State saved');
    } catch (error) {
      logger.error({ error }, 'Failed to save state');
    }
  }

  /**
   * Subscribe to agent events.
   */
  private subscribeToEvents(): void {
    const eventEmitter = getEventEmitter();

    // Task completed
    const unsubCompleted = eventEmitter.on('task.completed', async (event: TaskCompletedEvent) => {
      await this.handleTaskCompleted(event);
    });
    this.unsubscribers.push(unsubCompleted);

    // Task failed
    const unsubFailed = eventEmitter.on('task.failed', async (event: TaskFailedEvent) => {
      await this.handleTaskFailed(event);
    });
    this.unsubscribers.push(unsubFailed);

    // Approval decided
    const unsubApproval = eventEmitter.on('approval.decided', async (event: ApprovalDecidedEvent) => {
      await this.handleApprovalDecided(event);
    });
    this.unsubscribers.push(unsubApproval);
  }

  /**
   * Handle task completed event.
   */
  private async handleTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const { taskId, status, report } = event.payload;

    logger.info({ taskId, status }, 'Task completed');

    await this.workflowManager.onTaskCompleted(
      taskId,
      status === 'success' ? 'success' : 'failure',
      report.outputs
    );

    await this.saveState();
  }

  /**
   * Handle task failed event.
   */
  private async handleTaskFailed(event: TaskFailedEvent): Promise<void> {
    const { taskId, error, willRetry } = event.payload;

    logger.warn({ taskId, error, willRetry }, 'Task failed');

    if (!willRetry) {
      await this.workflowManager.onTaskCompleted(taskId, 'failure', { error });
      await this.saveState();
    }
  }

  /**
   * Handle approval decided event.
   */
  private async handleApprovalDecided(event: ApprovalDecidedEvent): Promise<void> {
    const { approvalId, decision, decidedBy, comments } = event.payload;

    logger.info({ approvalId, decision, decidedBy }, 'Approval decided');

    await this.workflowManager.onApprovalDecision(approvalId, decision, decidedBy, comments);
    await this.saveState();
  }

  // ========== Public API ==========

  /**
   * Create a new workflow.
   */
  createWorkflow(request: Parameters<WorkflowManager['createWorkflow']>[0], userId: string) {
    const result = this.workflowManager.createWorkflow(request, userId);
    if (result.success) {
      this.saveState();
    }
    return result;
  }

  /**
   * Get a workflow by ID.
   */
  getWorkflow(workflowId: string) {
    return this.workflowManager.getWorkflow(workflowId);
  }

  /**
   * Get all workflows.
   */
  getAllWorkflows() {
    return this.workflowManager.getAllWorkflows();
  }

  /**
   * Start a workflow.
   */
  async startWorkflow(workflowId: string) {
    const result = await this.workflowManager.start(workflowId);
    if (result.success) {
      await this.saveState();
    }
    return result;
  }

  /**
   * Pause a workflow.
   */
  async pauseWorkflow(workflowId: string) {
    const result = await this.workflowManager.pause(workflowId);
    if (result.success) {
      await this.saveState();
    }
    return result;
  }

  /**
   * Resume a workflow.
   */
  async resumeWorkflow(workflowId: string, userId: string) {
    const result = await this.workflowManager.resume(workflowId, userId);
    if (result.success) {
      await this.saveState();
    }
    return result;
  }

  /**
   * Abort a workflow.
   */
  async abortWorkflow(workflowId: string, reason: string) {
    const result = await this.workflowManager.abort(workflowId, reason);
    if (result.success) {
      await this.saveState();
    }
    return result;
  }

  /**
   * Get tasks for a workflow.
   */
  getWorkflowTasks(workflowId: string) {
    return this.workflowManager.getTaskRouter().getWorkflowTasks(workflowId);
  }

  /**
   * Get pending approvals.
   */
  getPendingApprovals() {
    return this.workflowManager.getApprovalManager().getPendingApprovals();
  }

  /**
   * Process an approval decision.
   */
  async processApprovalDecision(
    approvalId: string,
    decision: 'approve' | 'reject',
    userId: string,
    comments?: string
  ) {
    await this.workflowManager.onApprovalDecision(approvalId, decision, userId, comments);
    await this.saveState();
  }

  /**
   * Get workflow manager for advanced operations.
   */
  getWorkflowManager(): WorkflowManager {
    return this.workflowManager;
  }
}

// Singleton instance
let orchestratorInstance: OrchestratorAgent | null = null;

/**
 * Get the Orchestrator Agent instance.
 */
export function getOrchestratorAgent(): OrchestratorAgent {
  if (!orchestratorInstance) {
    orchestratorInstance = new OrchestratorAgent();
  }
  return orchestratorInstance;
}
