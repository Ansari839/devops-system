/**
 * Error Handler
 *
 * T057: Handles errors with context preservation for debugging and resolution.
 */

import type { WorkflowError, Task } from '../types/index.js';
import { classifyError, type ErrorClassification } from './error-classifier.js';
import { getLogger } from '../logging/logger.js';

const logger = getLogger().child({ component: 'ErrorHandler' });

/** Extended error context for debugging */
export interface ErrorContext {
  /** Original error */
  error: Error;
  /** Error classification */
  classification: ErrorClassification;
  /** Task that failed */
  task?: Task;
  /** Workflow ID */
  workflowId?: string;
  /** Additional context data */
  data?: Record<string, unknown>;
  /** Stack frames for debugging */
  stackFrames?: string[];
  /** Timestamp when error occurred */
  timestamp: string;
  /** Correlation ID for tracing */
  correlationId?: string;
}

/** Error handler options */
export interface ErrorHandlerOptions {
  /** Whether to include stack traces */
  includeStackTrace?: boolean;
  /** Maximum stack frame depth */
  maxStackFrames?: number;
  /** Additional context to include */
  additionalContext?: Record<string, unknown>;
}

/**
 * ErrorHandler - captures and preserves error context for resolution.
 */
export class ErrorHandler {
  private options: Required<ErrorHandlerOptions>;
  private errorHistory: ErrorContext[] = [];
  private maxHistorySize: number;

  constructor(options: ErrorHandlerOptions = {}, maxHistorySize = 100) {
    this.options = {
      includeStackTrace: options.includeStackTrace ?? true,
      maxStackFrames: options.maxStackFrames ?? 10,
      additionalContext: options.additionalContext ?? {},
    };
    this.maxHistorySize = maxHistorySize;
  }

  /**
   * Handle an error and create a context object.
   */
  handleError(
    error: Error,
    options: {
      task?: Task;
      workflowId?: string;
      correlationId?: string;
      data?: Record<string, unknown>;
    } = {}
  ): ErrorContext {
    const errorCode = this.extractErrorCode(error);
    const classification = classifyError(errorCode, error.message);

    const context: ErrorContext = {
      error,
      classification,
      task: options.task,
      workflowId: options.workflowId,
      correlationId: options.correlationId,
      data: {
        ...this.options.additionalContext,
        ...options.data,
      },
      timestamp: new Date().toISOString(),
    };

    // Add stack trace if enabled
    if (this.options.includeStackTrace && error.stack) {
      context.stackFrames = this.parseStackTrace(error.stack);
    }

    // Log the error
    this.logError(context);

    // Add to history
    this.addToHistory(context);

    return context;
  }

  /**
   * Create a WorkflowError from an ErrorContext.
   */
  createWorkflowError(context: ErrorContext): WorkflowError {
    return {
      code: this.extractErrorCode(context.error),
      message: context.error.message,
      taskId: context.task?.id ?? '',
      timestamp: context.timestamp,
      recoverable: context.classification.isTransient,
    };
  }

  /**
   * Get error resolution suggestions.
   */
  getResolutionSuggestions(context: ErrorContext): string[] {
    const suggestions: string[] = [];
    const { classification, error } = context;

    switch (classification.category) {
      case 'network':
        suggestions.push('Check network connectivity');
        suggestions.push('Verify the target service is running');
        suggestions.push('Check firewall rules and security groups');
        break;

      case 'timeout':
        suggestions.push('Increase timeout settings');
        suggestions.push('Check for resource contention');
        suggestions.push('Verify the service is responding');
        break;

      case 'authentication':
        suggestions.push('Verify credentials are correct');
        suggestions.push('Check if credentials have expired');
        suggestions.push('Refresh authentication tokens');
        break;

      case 'authorization':
        suggestions.push('Check IAM policies and permissions');
        suggestions.push('Verify the user has required roles');
        suggestions.push('Contact an administrator for access');
        break;

      case 'validation':
        suggestions.push('Review input data format');
        suggestions.push('Check schema requirements');
        suggestions.push('Validate configuration files');
        break;

      case 'resource':
        suggestions.push('Check resource quotas');
        suggestions.push('Wait for rate limits to reset');
        suggestions.push('Scale resources if needed');
        break;

      case 'infrastructure':
        suggestions.push('Check service health status');
        suggestions.push('Review infrastructure logs');
        suggestions.push('Contact infrastructure team');
        break;

      case 'application':
        suggestions.push('Review application logs');
        suggestions.push('Check recent code changes');
        suggestions.push('Verify build/deploy configuration');
        break;

      default:
        suggestions.push('Review error details');
        suggestions.push('Check system logs');
        suggestions.push('Contact support if issue persists');
    }

    return suggestions;
  }

  /**
   * Get error history.
   */
  getErrorHistory(): ErrorContext[] {
    return [...this.errorHistory];
  }

  /**
   * Get errors for a specific workflow.
   */
  getWorkflowErrors(workflowId: string): ErrorContext[] {
    return this.errorHistory.filter((ctx) => ctx.workflowId === workflowId);
  }

  /**
   * Clear error history.
   */
  clearHistory(): void {
    this.errorHistory = [];
  }

  /**
   * Extract error code from an error object.
   */
  private extractErrorCode(error: Error): string {
    if ('code' in error && typeof (error as NodeJS.ErrnoException).code === 'string') {
      return (error as NodeJS.ErrnoException).code!;
    }
    if ('status' in error && typeof (error as { status: number }).status === 'number') {
      return String((error as { status: number }).status);
    }
    if ('statusCode' in error && typeof (error as { statusCode: number }).statusCode === 'number') {
      return String((error as { statusCode: number }).statusCode);
    }
    return error.name || 'UNKNOWN_ERROR';
  }

  /**
   * Parse stack trace into frames.
   */
  private parseStackTrace(stack: string): string[] {
    const lines = stack.split('\n').slice(1); // Skip the error message line
    return lines
      .slice(0, this.options.maxStackFrames)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('at '));
  }

  /**
   * Log error with appropriate level.
   */
  private logError(context: ErrorContext): void {
    const logData = {
      errorCode: this.extractErrorCode(context.error),
      message: context.error.message,
      category: context.classification.category,
      isTransient: context.classification.isTransient,
      isRetryable: context.classification.isRetryable,
      suggestedAction: context.classification.suggestedAction,
      workflowId: context.workflowId,
      taskId: context.task?.id,
      correlationId: context.correlationId,
    };

    if (context.classification.isTransient) {
      logger.warn(logData, 'Transient error occurred');
    } else {
      logger.error(logData, 'Non-transient error occurred');
    }
  }

  /**
   * Add error context to history.
   */
  private addToHistory(context: ErrorContext): void {
    this.errorHistory.push(context);

    // Trim history if needed
    if (this.errorHistory.length > this.maxHistorySize) {
      this.errorHistory = this.errorHistory.slice(-this.maxHistorySize);
    }
  }
}

// Singleton instance
let errorHandlerInstance: ErrorHandler | null = null;

/**
 * Get the ErrorHandler singleton.
 */
export function getErrorHandler(): ErrorHandler {
  if (!errorHandlerInstance) {
    errorHandlerInstance = new ErrorHandler();
  }
  return errorHandlerInstance;
}

/**
 * Create an ErrorHandler with custom options.
 */
export function createErrorHandler(
  options: ErrorHandlerOptions = {},
  maxHistorySize = 100
): ErrorHandler {
  return new ErrorHandler(options, maxHistorySize);
}
