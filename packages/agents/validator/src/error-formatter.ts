/**
 * Validation Error Formatter
 *
 * T074: Formats validation errors with JSON paths for debugging.
 */

import type { ErrorObject } from 'ajv';

/** Formatted validation error */
export interface FormattedValidationError {
  /** JSON path to the error location */
  path: string;
  /** Error message */
  message: string;
  /** Schema keyword that failed */
  keyword: string;
  /** Expected value or constraint */
  expected?: string;
  /** Actual value received */
  actual?: unknown;
  /** Additional error params */
  params?: Record<string, unknown>;
}

/** Validation result */
export interface ValidationResult {
  valid: boolean;
  errors: FormattedValidationError[];
  errorCount: number;
  validatedAt: string;
}

/**
 * Format AJV errors into user-friendly format.
 */
export function formatAjvErrors(errors: ErrorObject[] | null | undefined): FormattedValidationError[] {
  if (!errors || errors.length === 0) {
    return [];
  }

  return errors.map((error) => formatSingleError(error));
}

/**
 * Format a single AJV error.
 */
function formatSingleError(error: ErrorObject): FormattedValidationError {
  const path = error.instancePath || '/';
  const keyword = error.keyword;
  const params = error.params as Record<string, unknown>;

  let message = error.message || 'Validation failed';
  let expected: string | undefined;

  // Enhance message based on keyword
  switch (keyword) {
    case 'required':
      const missingProp = params.missingProperty as string;
      message = `Missing required property: '${missingProp}'`;
      expected = `Property '${missingProp}' is required`;
      break;

    case 'type':
      const expectedType = params.type as string;
      message = `Invalid type: expected ${expectedType}`;
      expected = expectedType;
      break;

    case 'enum':
      const allowedValues = (params.allowedValues as unknown[]).join(', ');
      message = `Invalid value: must be one of [${allowedValues}]`;
      expected = allowedValues;
      break;

    case 'format':
      const format = params.format as string;
      message = `Invalid format: expected ${format}`;
      expected = format;
      break;

    case 'minimum':
      const min = params.limit as number;
      message = `Value must be >= ${min}`;
      expected = `>= ${min}`;
      break;

    case 'maximum':
      const max = params.limit as number;
      message = `Value must be <= ${max}`;
      expected = `<= ${max}`;
      break;

    case 'minLength':
      const minLen = params.limit as number;
      message = `String must have at least ${minLen} characters`;
      expected = `length >= ${minLen}`;
      break;

    case 'maxLength':
      const maxLen = params.limit as number;
      message = `String must have at most ${maxLen} characters`;
      expected = `length <= ${maxLen}`;
      break;

    case 'pattern':
      const pattern = params.pattern as string;
      message = `String must match pattern: ${pattern}`;
      expected = pattern;
      break;

    case 'additionalProperties':
      const additionalProp = params.additionalProperty as string;
      message = `Unknown property: '${additionalProp}'`;
      break;
  }

  return {
    path,
    message,
    keyword,
    expected,
    params,
  };
}

/**
 * Create a validation result.
 */
export function createValidationResult(
  valid: boolean,
  errors: FormattedValidationError[] = []
): ValidationResult {
  return {
    valid,
    errors,
    errorCount: errors.length,
    validatedAt: new Date().toISOString(),
  };
}

/**
 * Format validation errors as a human-readable string.
 */
export function formatErrorsAsString(errors: FormattedValidationError[]): string {
  if (errors.length === 0) {
    return 'No validation errors';
  }

  const lines = errors.map((error, index) => {
    return `${index + 1}. [${error.path}] ${error.message}`;
  });

  return `Validation failed with ${errors.length} error(s):\n${lines.join('\n')}`;
}

/**
 * Get a summary of validation errors.
 */
export function getErrorSummary(errors: FormattedValidationError[]): {
  totalErrors: number;
  byKeyword: Record<string, number>;
  byPath: Record<string, number>;
} {
  const byKeyword: Record<string, number> = {};
  const byPath: Record<string, number> = {};

  for (const error of errors) {
    byKeyword[error.keyword] = (byKeyword[error.keyword] || 0) + 1;
    byPath[error.path] = (byPath[error.path] || 0) + 1;
  }

  return {
    totalErrors: errors.length,
    byKeyword,
    byPath,
  };
}
