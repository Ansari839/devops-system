/**
 * Message Types for Agent-Orchestrator Communication
 *
 * Defines the event types matching events.schema.json.
 */

import type { AgentType, TaskType, TaskStatus } from '../types/task.js';
import type { ReportStatus, Report } from '../types/report.js';
import type { ApprovalGateType, HumanRole, ApprovalDecision } from '../types/approval.js';
import type { AgentStatus } from '../types/agent.js';
import type { WorkflowStatus } from '../types/workflow.js';

/** Base event structure */
export interface BaseEvent {
  /** Unique event identifier */
  eventId: string;
  /** ISO 8601 timestamp when event was created */
  timestamp: string;
  /** Agent that generated this event */
  source: AgentType;
  /** Workflow or task ID for event correlation */
  correlationId?: string;
}

/** Event types */
export type EventType =
  | 'task.assigned'
  | 'task.started'
  | 'task.progress'
  | 'task.completed'
  | 'task.failed'
  | 'approval.required'
  | 'approval.decided'
  | 'workflow.state_changed'
  | 'agent.heartbeat';

/** Task assigned event - sent by Orchestrator to agents */
export interface TaskAssignedEvent extends BaseEvent {
  type: 'task.assigned';
  payload: {
    taskId: string;
    workflowId: string;
    agent: Exclude<AgentType, 'orchestrator'>;
    taskType: TaskType;
    inputs: Record<string, unknown>;
    timeout?: number;
    retryPolicy?: {
      maxRetries: number;
      backoffMs: number[];
    };
  };
}

/** Task started event - sent by agent when task begins */
export interface TaskStartedEvent extends BaseEvent {
  type: 'task.started';
  payload: {
    taskId: string;
    workflowId: string;
  };
}

/** Task progress event - sent by agent during execution */
export interface TaskProgressEvent extends BaseEvent {
  type: 'task.progress';
  payload: {
    taskId: string;
    workflowId: string;
    progress: number; // 0-100
    message?: string;
    details?: Record<string, unknown>;
  };
}

/** Task completed event - sent by agent when task finishes */
export interface TaskCompletedEvent extends BaseEvent {
  type: 'task.completed';
  payload: {
    taskId: string;
    workflowId: string;
    status: ReportStatus;
    report: Report;
  };
}

/** Task failed event - sent by agent when task fails */
export interface TaskFailedEvent extends BaseEvent {
  type: 'task.failed';
  payload: {
    taskId: string;
    workflowId: string;
    error: {
      code: string;
      message: string;
      stack?: string;
      recoverable: boolean;
    };
    retryCount?: number;
    willRetry?: boolean;
  };
}

/** Approval required event - sent by Orchestrator */
export interface ApprovalRequiredEvent extends BaseEvent {
  type: 'approval.required';
  payload: {
    approvalId: string;
    workflowId: string;
    taskId: string;
    gateType: ApprovalGateType;
    requiredRole: Exclude<HumanRole, 'observer'>;
    context?: Record<string, unknown>;
    timeoutSeconds?: number;
  };
}

/** Approval decided event - sent when approval is decided */
export interface ApprovalDecidedEvent extends BaseEvent {
  type: 'approval.decided';
  payload: {
    approvalId: string;
    decision: ApprovalDecision;
    decidedBy: string;
    comments?: string;
  };
}

/** Workflow state changed event - sent by Orchestrator */
export interface WorkflowStateChangedEvent extends BaseEvent {
  type: 'workflow.state_changed';
  payload: {
    workflowId: string;
    previousStatus: WorkflowStatus;
    newStatus: WorkflowStatus;
    reason?: string;
  };
}

/** Agent heartbeat event - sent by agents periodically */
export interface AgentHeartbeatEvent extends BaseEvent {
  type: 'agent.heartbeat';
  payload: {
    agentId: string;
    status: Exclude<AgentStatus, 'offline'>;
    currentTaskId?: string;
    metrics?: {
      cpuPercent?: number;
      memoryMb?: number;
      uptime?: number;
    };
  };
}

/** Union of all event types */
export type AgentEvent =
  | TaskAssignedEvent
  | TaskStartedEvent
  | TaskProgressEvent
  | TaskCompletedEvent
  | TaskFailedEvent
  | ApprovalRequiredEvent
  | ApprovalDecidedEvent
  | WorkflowStateChangedEvent
  | AgentHeartbeatEvent;

/** Event handler function type */
export type EventHandler<T extends AgentEvent = AgentEvent> = (event: T) => void | Promise<void>;

/** Create a new event with generated ID and timestamp */
export function createEvent<T extends AgentEvent>(
  type: T['type'],
  source: AgentType,
  payload: T['payload'],
  correlationId?: string
): T {
  const { randomUUID } = require('crypto');
  return {
    eventId: randomUUID(),
    timestamp: new Date().toISOString(),
    source,
    correlationId,
    type,
    payload,
  } as T;
}
