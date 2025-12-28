/**
 * Audit Log Formatter
 *
 * Formats audit logs for ELK Stack ingestion and compliance reporting.
 */

import type { Workflow, WorkflowStatus } from '../types/workflow.js';
import type { Task, TaskStatus, AgentType } from '../types/task.js';
import type { Approval, ApprovalStatus, ApprovalDecision } from '../types/approval.js';

/** Audit event types */
export type AuditEventType =
  // Workflow events
  | 'workflow.created'
  | 'workflow.started'
  | 'workflow.paused'
  | 'workflow.resumed'
  | 'workflow.completed'
  | 'workflow.failed'
  | 'workflow.aborted'
  // Task events
  | 'task.created'
  | 'task.started'
  | 'task.completed'
  | 'task.failed'
  | 'task.skipped'
  // Approval events
  | 'approval.requested'
  | 'approval.granted'
  | 'approval.rejected'
  | 'approval.expired'
  // Agent events
  | 'agent.registered'
  | 'agent.heartbeat'
  | 'agent.error'
  | 'agent.offline';

/** Audit log entry */
export interface AuditLogEntry {
  /** Event timestamp (ISO 8601) */
  '@timestamp': string;
  /** Event type for categorization */
  eventType: AuditEventType;
  /** Actor who triggered the event (user or agent) */
  actor: string;
  /** Actor type */
  actorType: 'user' | 'agent' | 'system';
  /** Workflow ID */
  workflowId?: string;
  /** Task ID */
  taskId?: string;
  /** Approval ID */
  approvalId?: string;
  /** Agent ID */
  agentId?: string;
  /** Previous state (for transitions) */
  previousState?: string;
  /** New state (for transitions) */
  newState?: string;
  /** Additional context */
  context?: Record<string, unknown>;
  /** Correlation ID for tracing */
  correlationId?: string;
  /** Index name hint for ELK */
  _index?: string;
}

/**
 * Format a workflow state change as an audit log entry.
 */
export function formatWorkflowAudit(
  eventType: Extract<
    AuditEventType,
    | 'workflow.created'
    | 'workflow.started'
    | 'workflow.paused'
    | 'workflow.resumed'
    | 'workflow.completed'
    | 'workflow.failed'
    | 'workflow.aborted'
  >,
  workflow: Workflow,
  actor: string,
  previousStatus?: WorkflowStatus,
  context?: Record<string, unknown>
): AuditLogEntry {
  return {
    '@timestamp': new Date().toISOString(),
    eventType,
    actor,
    actorType: actor.startsWith('agent:') ? 'agent' : 'user',
    workflowId: workflow.id,
    previousState: previousStatus,
    newState: workflow.status,
    context: {
      workflowName: workflow.name,
      environment: workflow.environment,
      ...context,
    },
    correlationId: workflow.id,
    _index: `audit-workflow-${new Date().toISOString().slice(0, 7)}`,
  };
}

/**
 * Format a task state change as an audit log entry.
 */
export function formatTaskAudit(
  eventType: Extract<
    AuditEventType,
    'task.created' | 'task.started' | 'task.completed' | 'task.failed' | 'task.skipped'
  >,
  task: Task,
  actor: string,
  previousStatus?: TaskStatus,
  context?: Record<string, unknown>
): AuditLogEntry {
  return {
    '@timestamp': new Date().toISOString(),
    eventType,
    actor,
    actorType: 'agent',
    workflowId: task.workflowId,
    taskId: task.id,
    previousState: previousStatus,
    newState: task.status,
    context: {
      taskType: task.type,
      agent: task.agent,
      retryCount: task.retryCount,
      durationMs: task.durationMs,
      ...context,
    },
    correlationId: task.workflowId,
    _index: `audit-task-${new Date().toISOString().slice(0, 7)}`,
  };
}

/**
 * Format an approval event as an audit log entry.
 */
export function formatApprovalAudit(
  eventType: Extract<
    AuditEventType,
    'approval.requested' | 'approval.granted' | 'approval.rejected' | 'approval.expired'
  >,
  approval: Approval,
  actor: string,
  context?: Record<string, unknown>
): AuditLogEntry {
  return {
    '@timestamp': new Date().toISOString(),
    eventType,
    actor,
    actorType: eventType === 'approval.requested' ? 'system' : 'user',
    workflowId: approval.workflowId,
    taskId: approval.taskId,
    approvalId: approval.id,
    newState: approval.status,
    context: {
      gateType: approval.gateType,
      requiredRole: approval.requiredRole,
      decision: approval.decision,
      comments: approval.comments,
      ...context,
    },
    correlationId: approval.workflowId,
    _index: `audit-approval-${new Date().toISOString().slice(0, 7)}`,
  };
}

/**
 * Format an agent event as an audit log entry.
 */
export function formatAgentAudit(
  eventType: Extract<
    AuditEventType,
    'agent.registered' | 'agent.heartbeat' | 'agent.error' | 'agent.offline'
  >,
  agentId: string,
  agentType: AgentType,
  context?: Record<string, unknown>
): AuditLogEntry {
  return {
    '@timestamp': new Date().toISOString(),
    eventType,
    actor: `agent:${agentId}`,
    actorType: 'agent',
    agentId,
    context: {
      agentType,
      ...context,
    },
    _index: `audit-agent-${new Date().toISOString().slice(0, 7)}`,
  };
}

/**
 * Serialize audit log entry to JSON string.
 */
export function serializeAuditLog(entry: AuditLogEntry): string {
  return JSON.stringify(entry);
}

/**
 * Create a batch of audit log entries for bulk indexing.
 */
export function createBulkIndex(entries: AuditLogEntry[]): string {
  return entries
    .map((entry) => {
      const indexLine = JSON.stringify({
        index: { _index: entry._index },
      });
      const docLine = JSON.stringify(entry);
      return `${indexLine}\n${docLine}`;
    })
    .join('\n');
}
