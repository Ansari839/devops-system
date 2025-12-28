/**
 * Retry Manager
 *
 * T058: Implements retry logic with exponential backoff and jitter.
 */

import type { RetryPolicy } from '../types/agent.js';
import { isRetryableError } from './error-classifier.js';
import { getLogger } from '../logging/logger.js';

const logger = getLogger().child({ component: 'RetryManager' });

/** Default retry policy */
export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 3,
  backoffMs: [1000, 2000, 4000],
  retryableCodes: [
    'ECONNREFUSED',
    'ECONNRESET',
    'ETIMEDOUT',
    'ENOTFOUND',
    'NETWORK_ERROR',
    'SERVICE_UNAVAILABLE',
    '429',
    '502',
    '503',
    '504',
  ],
};

/** Retry attempt result */
export interface RetryAttemptResult<T> {
  success: boolean;
  result?: T;
  error?: Error;
  attempts: number;
  totalDurationMs: number;
}

/** Retry context for tracking state */
export interface RetryContext {
  taskId: string;
  attempt: number;
  maxAttempts: number;
  lastError?: Error;
  startedAt: Date;
}

/**
 * RetryManager - handles retry logic with exponential backoff.
 */
export class RetryManager {
  private policy: RetryPolicy;
  private jitterFactor: number;

  constructor(policy: Partial<RetryPolicy> = {}, jitterFactor = 0.1) {
    this.policy = { ...DEFAULT_RETRY_POLICY, ...policy };
    this.jitterFactor = jitterFactor;
  }

  /**
   * Calculate backoff delay for a given attempt.
   */
  getBackoffDelay(attempt: number): number {
    const { backoffMs } = this.policy;
    const index = Math.min(attempt, backoffMs.length - 1);
    const baseDelay = backoffMs[index];

    // Add jitter to prevent thundering herd
    const jitter = baseDelay * this.jitterFactor * (Math.random() * 2 - 1);
    return Math.max(0, Math.round(baseDelay + jitter));
  }

  /**
   * Check if an error should be retried.
   */
  shouldRetry(errorCode: string, attempt: number): boolean {
    // Check if we have retries remaining
    if (attempt >= this.policy.maxRetries) {
      return false;
    }

    // Check if error code is in our retryable list
    if (this.policy.retryableCodes.includes(errorCode)) {
      return true;
    }

    // Fall back to error classifier
    return isRetryableError(errorCode);
  }

  /**
   * Execute a function with retry logic.
   */
  async executeWithRetry<T>(
    fn: () => Promise<T>,
    options: {
      taskId: string;
      onRetry?: (context: RetryContext) => void;
    }
  ): Promise<RetryAttemptResult<T>> {
    const { taskId, onRetry } = options;
    const startedAt = new Date();
    let attempt = 0;
    let lastError: Error | undefined;

    while (attempt <= this.policy.maxRetries) {
      try {
        const result = await fn();
        return {
          success: true,
          result,
          attempts: attempt + 1,
          totalDurationMs: Date.now() - startedAt.getTime(),
        };
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        const errorCode = this.extractErrorCode(lastError);

        logger.warn(
          { taskId, attempt, errorCode, message: lastError.message },
          'Task execution failed'
        );

        // Check if we should retry
        if (!this.shouldRetry(errorCode, attempt)) {
          logger.info(
            { taskId, attempt, errorCode },
            'Error not retryable, giving up'
          );
          break;
        }

        // Check if we have retries remaining
        if (attempt >= this.policy.maxRetries) {
          logger.info(
            { taskId, attempt, maxRetries: this.policy.maxRetries },
            'Max retries exceeded'
          );
          break;
        }

        // Notify retry callback
        if (onRetry) {
          onRetry({
            taskId,
            attempt,
            maxAttempts: this.policy.maxRetries,
            lastError,
            startedAt,
          });
        }

        // Wait before retrying
        const delay = this.getBackoffDelay(attempt);
        logger.debug({ taskId, attempt, delayMs: delay }, 'Waiting before retry');
        await this.sleep(delay);

        attempt++;
      }
    }

    return {
      success: false,
      error: lastError,
      attempts: attempt + 1,
      totalDurationMs: Date.now() - startedAt.getTime(),
    };
  }

  /**
   * Extract error code from an error object.
   */
  private extractErrorCode(error: Error): string {
    // Check for code property
    if ('code' in error && typeof (error as NodeJS.ErrnoException).code === 'string') {
      return (error as NodeJS.ErrnoException).code!;
    }

    // Check for status property (HTTP errors)
    if ('status' in error && typeof (error as { status: number }).status === 'number') {
      return String((error as { status: number }).status);
    }

    // Check for statusCode property
    if ('statusCode' in error && typeof (error as { statusCode: number }).statusCode === 'number') {
      return String((error as { statusCode: number }).statusCode);
    }

    // Default to error name
    return error.name || 'UNKNOWN_ERROR';
  }

  /**
   * Sleep for a given number of milliseconds.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get the current retry policy.
   */
  getPolicy(): RetryPolicy {
    return { ...this.policy };
  }

  /**
   * Update the retry policy.
   */
  setPolicy(policy: Partial<RetryPolicy>): void {
    this.policy = { ...this.policy, ...policy };
  }
}

// Singleton instance
let retryManagerInstance: RetryManager | null = null;

/**
 * Get the RetryManager singleton.
 */
export function getRetryManager(): RetryManager {
  if (!retryManagerInstance) {
    retryManagerInstance = new RetryManager();
  }
  return retryManagerInstance;
}

/**
 * Create a RetryManager with custom policy.
 */
export function createRetryManager(
  policy: Partial<RetryPolicy> = {},
  jitterFactor = 0.1
): RetryManager {
  return new RetryManager(policy, jitterFactor);
}
