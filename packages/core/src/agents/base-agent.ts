/**
 * Base Agent Abstract Class
 *
 * Provides the foundation for all agent implementations
 * with lifecycle management, event handling, and task execution.
 */

import { randomUUID } from 'crypto';
import type { AgentType, TaskType, Task } from '../types/task.js';
import type { Agent, AgentStatus, AgentConfig, RetryPolicy } from '../types/agent.js';
import type { Report } from '../types/report.js';
import { DEFAULT_AGENT_CONFIG, AGENT_CAPABILITIES } from '../types/agent.js';
import { createReport } from '../types/report.js';
import { AgentEventEmitter, getEventEmitter } from './event-emitter.js';
import {
  createEvent,
  type TaskAssignedEvent,
  type TaskStartedEvent,
  type TaskCompletedEvent,
  type TaskFailedEvent,
  type TaskProgressEvent,
  type AgentHeartbeatEvent,
} from './message-types.js';

/** Agent lifecycle state */
export type AgentLifecycleState =
  | 'created'
  | 'initializing'
  | 'ready'
  | 'executing'
  | 'stopping'
  | 'stopped'
  | 'error';

/** Task execution context */
export interface TaskContext {
  taskId: string;
  workflowId: string;
  inputs: Record<string, unknown>;
  startedAt: Date;
  abortSignal?: AbortSignal;
}

/** Task execution result */
export interface TaskResult {
  status: 'success' | 'failure' | 'partial' | 'skipped';
  outputs: Record<string, unknown>;
  errors?: Array<{
    code: string;
    message: string;
    stack?: string;
    recoverable: boolean;
  }>;
}

/**
 * Abstract base class for all agents.
 */
export abstract class BaseAgent {
  /** Unique agent instance ID */
  readonly id: string;

  /** Agent type */
  abstract readonly type: AgentType;

  /** Agent version */
  readonly version: string = '1.0.0';

  /** Agent configuration */
  protected config: AgentConfig;

  /** Current lifecycle state */
  protected lifecycleState: AgentLifecycleState = 'created';

  /** Current agent status */
  protected status: AgentStatus = 'offline';

  /** Currently executing task ID */
  protected currentTaskId: string | null = null;

  /** Event emitter for messaging */
  protected eventEmitter: AgentEventEmitter;

  /** Heartbeat interval handle */
  private heartbeatInterval: NodeJS.Timeout | null = null;

  /** Last heartbeat timestamp */
  protected lastHeartbeat: Date = new Date();

  constructor(config: Partial<AgentConfig> = {}) {
    this.id = randomUUID();
    this.config = { ...DEFAULT_AGENT_CONFIG, ...config };
    this.eventEmitter = getEventEmitter();
  }

  /**
   * Get capabilities this agent provides.
   */
  get capabilities(): TaskType[] {
    return AGENT_CAPABILITIES[this.type] ?? [];
  }

  /**
   * Check if agent can handle a task type.
   */
  canHandle(taskType: TaskType): boolean {
    return this.capabilities.includes(taskType);
  }

  /**
   * Get current agent state as Agent object.
   */
  toAgent(): Agent {
    return {
      id: this.id,
      type: this.type,
      status: this.status,
      capabilities: this.capabilities,
      version: this.version,
      lastHeartbeat: this.lastHeartbeat.toISOString(),
      currentTaskId: this.currentTaskId,
      config: this.config,
    };
  }

  // ========== Lifecycle Methods ==========

  /**
   * Initialize the agent.
   * Override to add custom initialization logic.
   */
  async initialize(): Promise<void> {
    if (this.lifecycleState !== 'created') {
      throw new Error(`Cannot initialize agent in state: ${this.lifecycleState}`);
    }

    this.lifecycleState = 'initializing';

    try {
      await this.onInitialize();
      this.lifecycleState = 'ready';
      this.status = 'idle';
      this.startHeartbeat();
    } catch (error) {
      this.lifecycleState = 'error';
      this.status = 'error';
      throw error;
    }
  }

  /**
   * Stop the agent.
   */
  async stop(): Promise<void> {
    if (this.lifecycleState === 'stopped') return;

    this.lifecycleState = 'stopping';
    this.stopHeartbeat();

    try {
      await this.onStop();
    } finally {
      this.lifecycleState = 'stopped';
      this.status = 'offline';
    }
  }

  /**
   * Override to add custom initialization logic.
   */
  protected async onInitialize(): Promise<void> {
    // Default: no-op
  }

  /**
   * Override to add custom stop logic.
   */
  protected async onStop(): Promise<void> {
    // Default: no-op
  }

  // ========== Task Execution ==========

  /**
   * Execute a task.
   */
  async executeTask(task: Task): Promise<Report> {
    if (this.lifecycleState !== 'ready') {
      throw new Error(`Agent not ready. Current state: ${this.lifecycleState}`);
    }

    if (!this.canHandle(task.type)) {
      throw new Error(`Agent ${this.type} cannot handle task type: ${task.type}`);
    }

    this.lifecycleState = 'executing';
    this.status = 'busy';
    this.currentTaskId = task.id;

    const context: TaskContext = {
      taskId: task.id,
      workflowId: task.workflowId,
      inputs: task.inputs,
      startedAt: new Date(),
    };

    // Emit task started event
    await this.emitTaskStarted(context);

    try {
      // Execute with timeout
      const result = await this.executeWithTimeout(context);

      // Create and emit report
      const report = this.createTaskReport(context, result);
      await this.emitTaskCompleted(context, report);

      return report;
    } catch (error) {
      // Handle failure
      const errorInfo = this.formatError(error);
      await this.emitTaskFailed(context, errorInfo);

      // Create failure report
      return this.createTaskReport(context, {
        status: 'failure',
        outputs: {},
        errors: [errorInfo],
      });
    } finally {
      this.lifecycleState = 'ready';
      this.status = 'idle';
      this.currentTaskId = null;
    }
  }

  /**
   * Execute task with timeout.
   */
  private async executeWithTimeout(context: TaskContext): Promise<TaskResult> {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => {
      controller.abort();
    }, this.config.taskTimeoutMs);

    try {
      const contextWithSignal = { ...context, abortSignal: controller.signal };
      return await this.execute(contextWithSignal);
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Abstract method for task execution.
   * Must be implemented by concrete agents.
   */
  protected abstract execute(context: TaskContext): Promise<TaskResult>;

  // ========== Event Emission ==========

  /**
   * Emit task started event.
   */
  protected async emitTaskStarted(context: TaskContext): Promise<void> {
    const event = createEvent<TaskStartedEvent>(
      'task.started',
      this.type,
      {
        taskId: context.taskId,
        workflowId: context.workflowId,
      },
      context.workflowId
    );
    await this.eventEmitter.emit(event);
  }

  /**
   * Emit task progress event.
   */
  protected async emitProgress(
    context: TaskContext,
    progress: number,
    message?: string
  ): Promise<void> {
    const event = createEvent<TaskProgressEvent>(
      'task.progress',
      this.type,
      {
        taskId: context.taskId,
        workflowId: context.workflowId,
        progress,
        message,
      },
      context.workflowId
    );
    await this.eventEmitter.emit(event);
  }

  /**
   * Emit task completed event.
   */
  protected async emitTaskCompleted(context: TaskContext, report: Report): Promise<void> {
    const event = createEvent<TaskCompletedEvent>(
      'task.completed',
      this.type,
      {
        taskId: context.taskId,
        workflowId: context.workflowId,
        status: report.status,
        report,
      },
      context.workflowId
    );
    await this.eventEmitter.emit(event);
  }

  /**
   * Emit task failed event.
   */
  protected async emitTaskFailed(
    context: TaskContext,
    error: { code: string; message: string; stack?: string; recoverable: boolean }
  ): Promise<void> {
    const event = createEvent<TaskFailedEvent>(
      'task.failed',
      this.type,
      {
        taskId: context.taskId,
        workflowId: context.workflowId,
        error,
      },
      context.workflowId
    );
    await this.eventEmitter.emit(event);
  }

  // ========== Heartbeat ==========

  /**
   * Start heartbeat interval.
   */
  protected startHeartbeat(intervalMs: number = 10000): void {
    this.stopHeartbeat();
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeat();
    }, intervalMs);
    this.sendHeartbeat(); // Send immediately
  }

  /**
   * Stop heartbeat interval.
   */
  protected stopHeartbeat(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
  }

  /**
   * Send heartbeat event.
   */
  protected sendHeartbeat(): void {
    this.lastHeartbeat = new Date();
    const event = createEvent<AgentHeartbeatEvent>('agent.heartbeat', this.type, {
      agentId: this.id,
      status: this.status === 'offline' ? 'idle' : this.status,
      currentTaskId: this.currentTaskId ?? undefined,
    });
    this.eventEmitter.emitSync(event);
  }

  // ========== Helpers ==========

  /**
   * Create a task report.
   */
  protected createTaskReport(context: TaskContext, result: TaskResult): Report {
    const completedAt = new Date().toISOString();
    return createReport({
      taskId: context.taskId,
      agent: this.type,
      status: result.status,
      startedAt: context.startedAt.toISOString(),
      completedAt,
      inputs: context.inputs,
      outputs: result.outputs,
      errors: result.errors,
    });
  }

  /**
   * Format an error for reporting.
   */
  protected formatError(error: unknown): {
    code: string;
    message: string;
    stack?: string;
    recoverable: boolean;
  } {
    if (error instanceof Error) {
      return {
        code: error.name,
        message: error.message,
        stack: error.stack,
        recoverable: this.isRecoverableError(error),
      };
    }

    return {
      code: 'UNKNOWN_ERROR',
      message: String(error),
      recoverable: false,
    };
  }

  /**
   * Check if an error is recoverable.
   */
  protected isRecoverableError(error: Error): boolean {
    const code = error.name;
    return this.config.retryPolicy.retryableCodes.includes(code);
  }
}
