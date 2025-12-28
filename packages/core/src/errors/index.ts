/**
 * Error Handling Module
 *
 * Exports error classification, handling, and retry utilities.
 */

// Error classifier
export {
  classifyError,
  isRetryableError,
  isTransientError,
  getTransientErrorCodes,
  getNonTransientErrorCodes,
  type ErrorClassification,
  type ErrorCategory,
  type SuggestedAction,
} from './error-classifier.js';

// Error handler
export {
  ErrorHandler,
  getErrorHandler,
  createErrorHandler,
  type ErrorContext,
  type ErrorHandlerOptions,
} from './error-handler.js';

// Retry manager
export {
  RetryManager,
  getRetryManager,
  createRetryManager,
  DEFAULT_RETRY_POLICY,
  type RetryAttemptResult,
  type RetryContext,
} from './retry-manager.js';
