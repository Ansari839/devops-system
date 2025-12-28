/**
 * Logging Context Utility
 *
 * Manages correlation IDs and context propagation for distributed tracing.
 */

import { randomUUID } from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';

/** Logging context */
export interface LoggingContext {
  /** Correlation ID for request tracing */
  correlationId: string;
  /** Workflow ID if within workflow execution */
  workflowId?: string;
  /** Task ID if within task execution */
  taskId?: string;
  /** Agent ID if within agent context */
  agentId?: string;
  /** User ID if authenticated */
  userId?: string;
  /** Request ID from HTTP request */
  requestId?: string;
  /** Additional context fields */
  [key: string]: unknown;
}

// AsyncLocalStorage for context propagation
const contextStorage = new AsyncLocalStorage<LoggingContext>();

/**
 * Run a function with a logging context.
 */
export function runWithContext<T>(context: Partial<LoggingContext>, fn: () => T): T {
  const fullContext: LoggingContext = {
    correlationId: context.correlationId ?? randomUUID(),
    ...context,
  };
  return contextStorage.run(fullContext, fn);
}

/**
 * Run an async function with a logging context.
 */
export async function runWithContextAsync<T>(
  context: Partial<LoggingContext>,
  fn: () => Promise<T>
): Promise<T> {
  const fullContext: LoggingContext = {
    correlationId: context.correlationId ?? randomUUID(),
    ...context,
  };
  return contextStorage.run(fullContext, fn);
}

/**
 * Get the current logging context.
 */
export function getContext(): LoggingContext | undefined {
  return contextStorage.getStore();
}

/**
 * Get the current correlation ID.
 */
export function getCorrelationId(): string {
  const context = getContext();
  return context?.correlationId ?? randomUUID();
}

/**
 * Update the current context with additional fields.
 */
export function updateContext(updates: Partial<LoggingContext>): void {
  const current = getContext();
  if (current) {
    Object.assign(current, updates);
  }
}

/**
 * Create a child context with additional fields.
 */
export function createChildContext(
  parent: LoggingContext | undefined,
  additions: Partial<LoggingContext>
): LoggingContext {
  return {
    correlationId: parent?.correlationId ?? randomUUID(),
    ...parent,
    ...additions,
  };
}

/**
 * Extract context fields for logging.
 */
export function getContextForLogging(): Record<string, unknown> {
  const context = getContext();
  if (!context) return {};

  const { correlationId, workflowId, taskId, agentId, userId, requestId } = context;

  const result: Record<string, unknown> = { correlationId };

  if (workflowId) result.workflowId = workflowId;
  if (taskId) result.taskId = taskId;
  if (agentId) result.agentId = agentId;
  if (userId) result.userId = userId;
  if (requestId) result.requestId = requestId;

  return result;
}

/**
 * Create a workflow context.
 */
export function createWorkflowContext(
  workflowId: string,
  taskId?: string
): Partial<LoggingContext> {
  return {
    correlationId: workflowId,
    workflowId,
    taskId,
  };
}

/**
 * Create an agent context.
 */
export function createAgentContext(
  agentId: string,
  workflowId?: string,
  taskId?: string
): Partial<LoggingContext> {
  return {
    correlationId: workflowId ?? agentId,
    agentId,
    workflowId,
    taskId,
  };
}

/**
 * Create a request context.
 */
export function createRequestContext(
  requestId: string,
  userId?: string
): Partial<LoggingContext> {
  return {
    correlationId: requestId,
    requestId,
    userId,
  };
}

/**
 * Middleware helper to extract context from HTTP headers.
 */
export function extractContextFromHeaders(
  headers: Record<string, string | string[] | undefined>
): Partial<LoggingContext> {
  const correlationId =
    (headers['x-correlation-id'] as string) ??
    (headers['x-request-id'] as string) ??
    randomUUID();

  return {
    correlationId,
    requestId: headers['x-request-id'] as string | undefined,
    userId: headers['x-user-id'] as string | undefined,
  };
}

/**
 * Create headers for propagating context.
 */
export function createContextHeaders(): Record<string, string> {
  const context = getContext();
  if (!context) return {};

  const headers: Record<string, string> = {
    'x-correlation-id': context.correlationId,
  };

  if (context.requestId) {
    headers['x-request-id'] = context.requestId;
  }

  if (context.userId) {
    headers['x-user-id'] = context.userId;
  }

  return headers;
}
