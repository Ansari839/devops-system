/**
 * Workflow Tracer
 *
 * T083: Decision chain reconstruction from aggregated logs.
 */

import { getLogger } from '@devops/core';
import type { LogEntry } from './log-aggregator.js';

const logger = getLogger().child({ component: 'WorkflowTracer' });

/** Audit event types per OpenAPI spec */
export type AuditEventType =
  | 'workflow_created'
  | 'workflow_started'
  | 'workflow_paused'
  | 'workflow_resumed'
  | 'workflow_completed'
  | 'workflow_failed'
  | 'workflow_aborted'
  | 'task_started'
  | 'task_completed'
  | 'task_failed'
  | 'approval_requested'
  | 'approval_granted'
  | 'approval_rejected';

/** Audit event */
export interface AuditEvent {
  /** ISO 8601 timestamp */
  timestamp: string;
  /** Event type */
  type: AuditEventType;
  /** Actor who triggered the event */
  actor: string;
  /** Additional event details */
  details?: Record<string, unknown>;
}

/** Audit trail for a workflow */
export interface AuditTrail {
  /** Workflow ID */
  workflowId: string;
  /** Ordered list of audit events */
  events: AuditEvent[];
}

/** Pattern matching rule for log-to-event conversion */
interface EventPattern {
  /** Keywords to match in log message (case-insensitive) */
  keywords: string[];
  /** Event type to generate */
  eventType: AuditEventType;
  /** Function to extract actor from log entry */
  actorExtractor: (log: LogEntry) => string;
  /** Function to extract details from log entry */
  detailsExtractor?: (log: LogEntry) => Record<string, unknown> | undefined;
}

/** Event patterns for log-to-event conversion */
const EVENT_PATTERNS: EventPattern[] = [
  {
    keywords: ['workflow created'],
    eventType: 'workflow_created',
    actorExtractor: (log) =>
      (log.metadata?.initiatedBy as string) ??
      (log.metadata?.createdBy as string) ??
      'system',
    detailsExtractor: (log) => ({
      name: log.metadata?.name,
      environment: log.metadata?.environment,
      branch: log.metadata?.branch,
    }),
  },
  {
    keywords: ['workflow started'],
    eventType: 'workflow_started',
    actorExtractor: (log) => log.agentType ?? 'orchestrator',
  },
  {
    keywords: ['workflow paused'],
    eventType: 'workflow_paused',
    actorExtractor: (log) => log.agentType ?? 'orchestrator',
    detailsExtractor: (log) => ({
      reason: log.metadata?.reason,
      pausedAt: log.metadata?.pausedAt,
    }),
  },
  {
    keywords: ['workflow resumed'],
    eventType: 'workflow_resumed',
    actorExtractor: (log) =>
      (log.metadata?.resumedBy as string) ??
      (log.metadata?.actor as string) ??
      'operator',
    detailsExtractor: (log) => ({
      comments: log.metadata?.comments,
    }),
  },
  {
    keywords: ['workflow completed'],
    eventType: 'workflow_completed',
    actorExtractor: (log) => log.agentType ?? 'orchestrator',
    detailsExtractor: (log) => ({
      totalTasks: log.metadata?.totalTasks,
      durationMs: log.metadata?.durationMs ?? log.metadata?.totalDurationMs,
    }),
  },
  {
    keywords: ['workflow failed'],
    eventType: 'workflow_failed',
    actorExtractor: (log) => log.agentType ?? 'orchestrator',
    detailsExtractor: (log) => ({
      error: log.metadata?.error,
      recoverable: log.metadata?.recoverable,
      taskId: log.metadata?.taskId,
    }),
  },
  {
    keywords: ['workflow aborted'],
    eventType: 'workflow_aborted',
    actorExtractor: (log) =>
      (log.metadata?.abortedBy as string) ??
      (log.metadata?.actor as string) ??
      'operator',
    detailsExtractor: (log) => ({
      reason: log.metadata?.reason,
    }),
  },
  {
    keywords: ['task started'],
    eventType: 'task_started',
    actorExtractor: (log) => log.agentType ?? 'unknown',
    detailsExtractor: (log) => ({
      taskId: log.taskId,
      taskType: log.metadata?.taskType ?? log.metadata?.type,
    }),
  },
  {
    keywords: ['task completed'],
    eventType: 'task_completed',
    actorExtractor: (log) => log.agentType ?? 'unknown',
    detailsExtractor: (log) => ({
      taskId: log.taskId,
      durationMs: log.metadata?.durationMs,
      outputs: log.metadata?.outputs,
    }),
  },
  {
    keywords: ['task failed'],
    eventType: 'task_failed',
    actorExtractor: (log) => log.agentType ?? 'unknown',
    detailsExtractor: (log) => ({
      taskId: log.taskId,
      error: log.metadata?.error,
      recoverable: log.metadata?.recoverable,
    }),
  },
  {
    keywords: ['approval requested'],
    eventType: 'approval_requested',
    actorExtractor: () => 'orchestrator',
    detailsExtractor: (log) => ({
      gateType: log.metadata?.gateType,
      requiredRole: log.metadata?.requiredRole,
      taskId: log.taskId,
    }),
  },
  {
    keywords: ['approval granted', 'approved'],
    eventType: 'approval_granted',
    actorExtractor: (log) =>
      (log.metadata?.approver as string) ??
      (log.metadata?.decidedBy as string) ??
      'unknown',
    detailsExtractor: (log) => ({
      comments: log.metadata?.comments,
      approvalId: log.metadata?.approvalId,
    }),
  },
  {
    keywords: ['approval rejected', 'rejected'],
    eventType: 'approval_rejected',
    actorExtractor: (log) =>
      (log.metadata?.approver as string) ??
      (log.metadata?.decidedBy as string) ??
      'unknown',
    detailsExtractor: (log) => ({
      comments: log.metadata?.comments,
      reason: log.metadata?.reason,
      approvalId: log.metadata?.approvalId,
    }),
  },
];

/**
 * WorkflowTracer - Reconstructs decision chains from logs.
 */
export class WorkflowTracer {
  private patterns: EventPattern[];

  constructor(customPatterns?: EventPattern[]) {
    this.patterns = customPatterns ?? EVENT_PATTERNS;
  }

  /**
   * Trace a workflow by converting logs to audit events.
   */
  async traceWorkflow(logs: LogEntry[]): Promise<AuditEvent[]> {
    const events: AuditEvent[] = [];

    for (const log of logs) {
      const event = this.logToEvent(log);
      if (event) {
        events.push(event);
      }
    }

    logger.debug(
      { inputLogs: logs.length, outputEvents: events.length },
      'Workflow trace completed'
    );

    return events;
  }

  /**
   * Build complete audit trail for a workflow.
   */
  async buildAuditTrail(workflowId: string, logs: LogEntry[]): Promise<AuditTrail> {
    // Filter logs for this workflow
    const workflowLogs = logs.filter((log) => log.workflowId === workflowId);

    // Sort by timestamp
    workflowLogs.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // Convert to events
    const events = await this.traceWorkflow(workflowLogs);

    logger.info(
      { workflowId, logCount: workflowLogs.length, eventCount: events.length },
      'Audit trail built'
    );

    return {
      workflowId,
      events,
    };
  }

  /**
   * Convert a single log entry to an audit event.
   */
  private logToEvent(log: LogEntry): AuditEvent | null {
    const message = log.message.toLowerCase();

    // Find matching pattern
    for (const pattern of this.patterns) {
      const matches = pattern.keywords.some((keyword) =>
        message.includes(keyword.toLowerCase())
      );

      if (matches) {
        const actor = pattern.actorExtractor(log);
        const details = pattern.detailsExtractor?.(log);

        // Clean up undefined values from details
        const cleanDetails = details
          ? Object.fromEntries(
              Object.entries(details).filter(([_, v]) => v !== undefined)
            )
          : undefined;

        return {
          timestamp: log.timestamp,
          type: pattern.eventType,
          actor,
          details:
            cleanDetails && Object.keys(cleanDetails).length > 0
              ? cleanDetails
              : undefined,
        };
      }
    }

    return null;
  }

  /**
   * Analyze an audit trail for potential issues.
   */
  analyzeTrail(trail: AuditTrail): TrailAnalysis {
    const events = trail.events;
    const issues: string[] = [];
    const metrics: TrailMetrics = {
      totalEvents: events.length,
      workflowEvents: 0,
      taskEvents: 0,
      approvalEvents: 0,
      errorEvents: 0,
    };

    // Count event types
    for (const event of events) {
      if (event.type.startsWith('workflow_')) {
        metrics.workflowEvents++;
      } else if (event.type.startsWith('task_')) {
        metrics.taskEvents++;
      } else if (event.type.startsWith('approval_')) {
        metrics.approvalEvents++;
      }

      if (event.type === 'task_failed' || event.type === 'workflow_failed') {
        metrics.errorEvents++;
      }
    }

    // Check for workflow lifecycle consistency
    const hasCreated = events.some((e) => e.type === 'workflow_created');
    const hasStarted = events.some((e) => e.type === 'workflow_started');
    const hasEnded = events.some(
      (e) =>
        e.type === 'workflow_completed' ||
        e.type === 'workflow_failed' ||
        e.type === 'workflow_aborted'
    );

    if (!hasCreated) {
      issues.push('Missing workflow_created event');
    }

    if (hasStarted && !hasCreated) {
      issues.push('Workflow started without creation event');
    }

    if (hasEnded && !hasStarted) {
      issues.push('Workflow ended without start event');
    }

    // Check chronological order
    for (let i = 1; i < events.length; i++) {
      const prevTime = new Date(events[i - 1].timestamp).getTime();
      const currTime = new Date(events[i].timestamp).getTime();
      if (currTime < prevTime) {
        issues.push(`Events out of chronological order at index ${i}`);
        break;
      }
    }

    // Calculate duration if possible
    if (events.length >= 2) {
      const firstEvent = events[0];
      const lastEvent = events[events.length - 1];
      metrics.durationMs =
        new Date(lastEvent.timestamp).getTime() -
        new Date(firstEvent.timestamp).getTime();
    }

    return {
      workflowId: trail.workflowId,
      metrics,
      issues,
      isComplete: hasCreated && hasStarted && hasEnded,
      isValid: issues.length === 0,
    };
  }
}

/** Trail analysis result */
export interface TrailAnalysis {
  workflowId: string;
  metrics: TrailMetrics;
  issues: string[];
  isComplete: boolean;
  isValid: boolean;
}

/** Trail metrics */
export interface TrailMetrics {
  totalEvents: number;
  workflowEvents: number;
  taskEvents: number;
  approvalEvents: number;
  errorEvents: number;
  durationMs?: number;
}

// Singleton instance
let tracerInstance: WorkflowTracer | null = null;

/**
 * Get the WorkflowTracer singleton.
 */
export function getWorkflowTracer(): WorkflowTracer {
  if (!tracerInstance) {
    tracerInstance = new WorkflowTracer();
  }
  return tracerInstance;
}

/**
 * Create a new WorkflowTracer (for testing).
 */
export function createWorkflowTracer(patterns?: EventPattern[]): WorkflowTracer {
  return new WorkflowTracer(patterns);
}
