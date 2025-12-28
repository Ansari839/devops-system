/**
 * Validation Handler
 *
 * T077: Handles validation failures by pausing workflows and notifying.
 */

import type { Workflow, WorkflowError, Report, Task } from '@devops/core';
import { getLogger, getEventEmitter, createEvent } from '@devops/core';
import type { WorkflowStateChangedEvent } from '@devops/core';
import { pauseWorkflowOnError } from './workflow-state-machine.js';

const logger = getLogger().child({ component: 'ValidationHandler' });

/** Validation failure details */
export interface ValidationFailure {
  taskId: string;
  workflowId: string;
  validationType: 'report' | 'state' | 'contract';
  errors: Array<{
    path: string;
    message: string;
    keyword: string;
  }>;
  timestamp: string;
}

/** Validation handler options */
export interface ValidationHandlerOptions {
  /** Whether to pause workflow on validation failure */
  pauseOnFailure?: boolean;
  /** Whether to notify on validation failure */
  notifyOnFailure?: boolean;
  /** Whether validation errors are recoverable */
  recoverable?: boolean;
}

const DEFAULT_OPTIONS: Required<ValidationHandlerOptions> = {
  pauseOnFailure: true,
  notifyOnFailure: true,
  recoverable: true,
};

/**
 * ValidationHandler - handles validation failures in workflow pipeline.
 */
export class ValidationHandler {
  private options: Required<ValidationHandlerOptions>;
  private failureHistory: ValidationFailure[] = [];
  private maxHistorySize: number;

  constructor(
    options: ValidationHandlerOptions = {},
    maxHistorySize = 100
  ) {
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.maxHistorySize = maxHistorySize;
  }

  /**
   * Handle a report validation failure.
   */
  async handleReportValidationFailure(
    workflow: Workflow,
    task: Task,
    report: Report,
    errors: Array<{ path: string; message: string; keyword: string }>
  ): Promise<void> {
    const failure: ValidationFailure = {
      taskId: task.id,
      workflowId: workflow.id,
      validationType: 'report',
      errors,
      timestamp: new Date().toISOString(),
    };

    this.recordFailure(failure);

    logger.warn(
      {
        workflowId: workflow.id,
        taskId: task.id,
        errorCount: errors.length,
      },
      'Report validation failed'
    );

    if (this.options.pauseOnFailure) {
      await this.pauseWorkflow(workflow, task, 'Report validation failed', errors);
    }

    if (this.options.notifyOnFailure) {
      await this.sendValidationFailureNotification(failure);
    }
  }

  /**
   * Handle a state validation failure.
   */
  async handleStateValidationFailure(
    workflow: Workflow,
    errors: Array<{ path: string; message: string; keyword: string }>
  ): Promise<void> {
    const failure: ValidationFailure = {
      taskId: workflow.currentTask || '',
      workflowId: workflow.id,
      validationType: 'state',
      errors,
      timestamp: new Date().toISOString(),
    };

    this.recordFailure(failure);

    logger.error(
      {
        workflowId: workflow.id,
        errorCount: errors.length,
      },
      'State validation failed'
    );

    // State validation failures are always critical
    const task = workflow.currentTask
      ? ({ id: workflow.currentTask, workflowId: workflow.id } as Task)
      : null;

    if (this.options.pauseOnFailure && task) {
      await this.pauseWorkflow(workflow, task, 'State validation failed', errors);
    }

    if (this.options.notifyOnFailure) {
      await this.sendValidationFailureNotification(failure);
    }
  }

  /**
   * Handle a contract validation failure.
   */
  async handleContractValidationFailure(
    workflow: Workflow,
    task: Task,
    endpoint: string,
    errors: Array<{ path: string; message: string; keyword: string }>
  ): Promise<void> {
    const failure: ValidationFailure = {
      taskId: task.id,
      workflowId: workflow.id,
      validationType: 'contract',
      errors,
      timestamp: new Date().toISOString(),
    };

    this.recordFailure(failure);

    logger.warn(
      {
        workflowId: workflow.id,
        taskId: task.id,
        endpoint,
        errorCount: errors.length,
      },
      'Contract validation failed'
    );

    if (this.options.pauseOnFailure) {
      await this.pauseWorkflow(
        workflow,
        task,
        `Contract validation failed for ${endpoint}`,
        errors
      );
    }

    if (this.options.notifyOnFailure) {
      await this.sendValidationFailureNotification(failure);
    }
  }

  /**
   * Pause a workflow due to validation failure.
   */
  private async pauseWorkflow(
    workflow: Workflow,
    task: Task,
    message: string,
    errors: Array<{ path: string; message: string; keyword: string }>
  ): Promise<void> {
    const error: WorkflowError = {
      code: 'VALIDATION_FAILED',
      message: `${message}: ${errors.map((e) => e.message).join('; ')}`,
      taskId: task.id,
      timestamp: new Date().toISOString(),
      recoverable: this.options.recoverable,
    };

    const previousStatus = workflow.status;
    const result = pauseWorkflowOnError(workflow, error);

    if (result.success) {
      // Emit state change event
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

      logger.info(
        { workflowId: workflow.id, taskId: task.id },
        'Workflow paused due to validation failure'
      );
    }
  }

  /**
   * Send notification about validation failure.
   */
  private async sendValidationFailureNotification(
    failure: ValidationFailure
  ): Promise<void> {
    // Emit validation failure event for notifier agent to handle
    const eventEmitter = getEventEmitter();

    // Using a generic event structure
    const event = createEvent(
      'validation.failed' as any,
      'validator',
      {
        workflowId: failure.workflowId,
        taskId: failure.taskId,
        validationType: failure.validationType,
        errorCount: failure.errors.length,
        errors: failure.errors,
        timestamp: failure.timestamp,
      },
      failure.workflowId
    );

    await eventEmitter.emit(event);

    logger.debug(
      { workflowId: failure.workflowId },
      'Validation failure notification sent'
    );
  }

  /**
   * Record a validation failure in history.
   */
  private recordFailure(failure: ValidationFailure): void {
    this.failureHistory.push(failure);

    if (this.failureHistory.length > this.maxHistorySize) {
      this.failureHistory = this.failureHistory.slice(-this.maxHistorySize);
    }
  }

  /**
   * Get validation failure history.
   */
  getFailureHistory(): ValidationFailure[] {
    return [...this.failureHistory];
  }

  /**
   * Get failures for a specific workflow.
   */
  getWorkflowFailures(workflowId: string): ValidationFailure[] {
    return this.failureHistory.filter((f) => f.workflowId === workflowId);
  }

  /**
   * Get failure statistics.
   */
  getFailureStats(): {
    total: number;
    byType: Record<string, number>;
    recent: number;
  } {
    const oneHourAgo = Date.now() - 3600000;
    const byType: Record<string, number> = {};

    let recent = 0;

    for (const failure of this.failureHistory) {
      byType[failure.validationType] = (byType[failure.validationType] || 0) + 1;

      if (new Date(failure.timestamp).getTime() > oneHourAgo) {
        recent++;
      }
    }

    return {
      total: this.failureHistory.length,
      byType,
      recent,
    };
  }

  /**
   * Clear failure history.
   */
  clearHistory(): void {
    this.failureHistory = [];
  }
}

// Singleton instance
let validationHandlerInstance: ValidationHandler | null = null;

/**
 * Get the ValidationHandler singleton.
 */
export function getValidationHandler(): ValidationHandler {
  if (!validationHandlerInstance) {
    validationHandlerInstance = new ValidationHandler();
  }
  return validationHandlerInstance;
}

/**
 * Create a ValidationHandler with custom options.
 */
export function createValidationHandler(
  options: ValidationHandlerOptions = {},
  maxHistorySize = 100
): ValidationHandler {
  return new ValidationHandler(options, maxHistorySize);
}
