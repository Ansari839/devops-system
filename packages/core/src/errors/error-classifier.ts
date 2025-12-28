/**
 * Error Classifier
 *
 * T059: Classifies errors as transient (retryable) or non-transient (requires human intervention).
 */

/** Error classification result */
export interface ErrorClassification {
  isTransient: boolean;
  isRetryable: boolean;
  category: ErrorCategory;
  suggestedAction: SuggestedAction;
}

/** Error categories */
export type ErrorCategory =
  | 'network'
  | 'timeout'
  | 'resource'
  | 'authentication'
  | 'authorization'
  | 'validation'
  | 'infrastructure'
  | 'application'
  | 'unknown';

/** Suggested actions for error resolution */
export type SuggestedAction =
  | 'retry'
  | 'wait_and_retry'
  | 'manual_intervention'
  | 'escalate'
  | 'abort';

/** Transient error codes that should be retried automatically */
const TRANSIENT_ERROR_CODES = new Set([
  // Network errors
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'ENOTFOUND',
  'ENETUNREACH',
  'EHOSTUNREACH',
  'EPIPE',
  'EAI_AGAIN',
  // HTTP status codes (as strings)
  '429', // Too Many Requests
  '502', // Bad Gateway
  '503', // Service Unavailable
  '504', // Gateway Timeout
  // Custom transient codes
  'NETWORK_ERROR',
  'SERVICE_UNAVAILABLE',
  'RATE_LIMITED',
  'TEMPORARY_FAILURE',
  'RESOURCE_BUSY',
  'LOCK_TIMEOUT',
  'CONNECTION_POOL_EXHAUSTED',
]);

/** Non-transient error codes that require human intervention */
const NON_TRANSIENT_ERROR_CODES = new Set([
  // Authentication/Authorization
  'PERMISSION_DENIED',
  'ACCESS_DENIED',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'INVALID_CREDENTIALS',
  'TOKEN_EXPIRED',
  // Validation
  'VALIDATION_ERROR',
  'INVALID_INPUT',
  'SCHEMA_VALIDATION_FAILED',
  'INVALID_CONFIGURATION',
  // Resource errors
  'NOT_FOUND',
  'RESOURCE_NOT_FOUND',
  'ALREADY_EXISTS',
  'CONFLICT',
  // Infrastructure
  'QUOTA_EXCEEDED',
  'INSUFFICIENT_RESOURCES',
  'DISK_FULL',
  // Application errors
  'BUILD_FAILED',
  'DEPLOY_FAILED',
  'TEST_FAILED',
]);

/**
 * Classify an error based on its code and message.
 */
export function classifyError(
  code: string,
  message?: string
): ErrorClassification {
  // Check for known transient errors
  if (TRANSIENT_ERROR_CODES.has(code)) {
    return {
      isTransient: true,
      isRetryable: true,
      category: categorizeError(code),
      suggestedAction: 'retry',
    };
  }

  // Check for known non-transient errors
  if (NON_TRANSIENT_ERROR_CODES.has(code)) {
    return {
      isTransient: false,
      isRetryable: false,
      category: categorizeError(code),
      suggestedAction: getSuggestedAction(code),
    };
  }

  // Check message patterns for additional classification
  if (message) {
    const classification = classifyByMessage(message);
    if (classification) {
      return classification;
    }
  }

  // Default: unknown error, assume non-transient
  return {
    isTransient: false,
    isRetryable: false,
    category: 'unknown',
    suggestedAction: 'manual_intervention',
  };
}

/**
 * Categorize an error based on its code.
 */
function categorizeError(code: string): ErrorCategory {
  // Network errors
  if (['ECONNREFUSED', 'ECONNRESET', 'ENETUNREACH', 'EHOSTUNREACH', 'EPIPE', 'NETWORK_ERROR'].includes(code)) {
    return 'network';
  }

  // Timeout errors
  if (['ETIMEDOUT', 'LOCK_TIMEOUT', '504'].includes(code)) {
    return 'timeout';
  }

  // Resource errors
  if (['RATE_LIMITED', 'RESOURCE_BUSY', '429', 'QUOTA_EXCEEDED', 'INSUFFICIENT_RESOURCES'].includes(code)) {
    return 'resource';
  }

  // Authentication errors
  if (['UNAUTHORIZED', 'INVALID_CREDENTIALS', 'TOKEN_EXPIRED'].includes(code)) {
    return 'authentication';
  }

  // Authorization errors
  if (['PERMISSION_DENIED', 'ACCESS_DENIED', 'FORBIDDEN'].includes(code)) {
    return 'authorization';
  }

  // Validation errors
  if (['VALIDATION_ERROR', 'INVALID_INPUT', 'SCHEMA_VALIDATION_FAILED', 'INVALID_CONFIGURATION'].includes(code)) {
    return 'validation';
  }

  // Infrastructure errors
  if (['SERVICE_UNAVAILABLE', '502', '503', 'DISK_FULL'].includes(code)) {
    return 'infrastructure';
  }

  // Application errors
  if (['BUILD_FAILED', 'DEPLOY_FAILED', 'TEST_FAILED'].includes(code)) {
    return 'application';
  }

  return 'unknown';
}

/**
 * Get suggested action based on error code.
 */
function getSuggestedAction(code: string): SuggestedAction {
  // Authentication issues need credential refresh
  if (['UNAUTHORIZED', 'INVALID_CREDENTIALS', 'TOKEN_EXPIRED'].includes(code)) {
    return 'manual_intervention';
  }

  // Authorization issues need policy changes
  if (['PERMISSION_DENIED', 'ACCESS_DENIED', 'FORBIDDEN'].includes(code)) {
    return 'escalate';
  }

  // Validation issues need input fixes
  if (['VALIDATION_ERROR', 'INVALID_INPUT', 'SCHEMA_VALIDATION_FAILED'].includes(code)) {
    return 'manual_intervention';
  }

  // Resource issues might resolve with time
  if (['QUOTA_EXCEEDED', 'INSUFFICIENT_RESOURCES'].includes(code)) {
    return 'wait_and_retry';
  }

  return 'manual_intervention';
}

/**
 * Classify error based on message patterns.
 */
function classifyByMessage(message: string): ErrorClassification | null {
  const lowerMessage = message.toLowerCase();

  // Network-related messages
  if (lowerMessage.includes('connection refused') ||
      lowerMessage.includes('network unreachable') ||
      lowerMessage.includes('host not found')) {
    return {
      isTransient: true,
      isRetryable: true,
      category: 'network',
      suggestedAction: 'retry',
    };
  }

  // Timeout messages
  if (lowerMessage.includes('timeout') || lowerMessage.includes('timed out')) {
    return {
      isTransient: true,
      isRetryable: true,
      category: 'timeout',
      suggestedAction: 'retry',
    };
  }

  // Rate limiting messages
  if (lowerMessage.includes('rate limit') || lowerMessage.includes('too many requests')) {
    return {
      isTransient: true,
      isRetryable: true,
      category: 'resource',
      suggestedAction: 'wait_and_retry',
    };
  }

  // Permission messages
  if (lowerMessage.includes('permission denied') ||
      lowerMessage.includes('access denied') ||
      lowerMessage.includes('unauthorized')) {
    return {
      isTransient: false,
      isRetryable: false,
      category: 'authorization',
      suggestedAction: 'escalate',
    };
  }

  return null;
}

/**
 * Check if an error code is retryable.
 */
export function isRetryableError(code: string): boolean {
  return TRANSIENT_ERROR_CODES.has(code);
}

/**
 * Check if an error code is transient.
 */
export function isTransientError(code: string): boolean {
  return TRANSIENT_ERROR_CODES.has(code);
}

/**
 * Get all known transient error codes.
 */
export function getTransientErrorCodes(): string[] {
  return Array.from(TRANSIENT_ERROR_CODES);
}

/**
 * Get all known non-transient error codes.
 */
export function getNonTransientErrorCodes(): string[] {
  return Array.from(NON_TRANSIENT_ERROR_CODES);
}
