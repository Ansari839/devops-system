/**
 * Audit Timeline Component
 *
 * T088: Displays workflow audit trail as a timeline.
 */

'use client';

import { useMemo } from 'react';

/** Audit event types */
type AuditEventType =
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
  timestamp: string;
  type: AuditEventType;
  actor: string;
  details?: Record<string, unknown>;
}

/** Audit trail */
export interface AuditTrail {
  workflowId: string;
  events: AuditEvent[];
}

/** Component props */
interface AuditTimelineProps {
  trail: AuditTrail;
  className?: string;
}

/** Event type configuration */
const EVENT_CONFIG: Record<
  AuditEventType,
  { icon: string; color: string; label: string }
> = {
  workflow_created: { icon: '📋', color: 'bg-blue-100 border-blue-500', label: 'Workflow Created' },
  workflow_started: { icon: '▶️', color: 'bg-green-100 border-green-500', label: 'Workflow Started' },
  workflow_paused: { icon: '⏸️', color: 'bg-yellow-100 border-yellow-500', label: 'Workflow Paused' },
  workflow_resumed: { icon: '▶️', color: 'bg-green-100 border-green-500', label: 'Workflow Resumed' },
  workflow_completed: { icon: '✅', color: 'bg-green-100 border-green-500', label: 'Workflow Completed' },
  workflow_failed: { icon: '❌', color: 'bg-red-100 border-red-500', label: 'Workflow Failed' },
  workflow_aborted: { icon: '🛑', color: 'bg-red-100 border-red-500', label: 'Workflow Aborted' },
  task_started: { icon: '⚙️', color: 'bg-blue-100 border-blue-500', label: 'Task Started' },
  task_completed: { icon: '✔️', color: 'bg-green-100 border-green-500', label: 'Task Completed' },
  task_failed: { icon: '⚠️', color: 'bg-red-100 border-red-500', label: 'Task Failed' },
  approval_requested: { icon: '🔔', color: 'bg-purple-100 border-purple-500', label: 'Approval Requested' },
  approval_granted: { icon: '👍', color: 'bg-green-100 border-green-500', label: 'Approval Granted' },
  approval_rejected: { icon: '👎', color: 'bg-red-100 border-red-500', label: 'Approval Rejected' },
};

/**
 * Format timestamp for display.
 */
function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Format duration between two timestamps.
 */
function formatDuration(start: string, end: string): string {
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  const durationMs = endMs - startMs;

  if (durationMs < 1000) {
    return `${durationMs}ms`;
  }
  if (durationMs < 60000) {
    return `${Math.round(durationMs / 1000)}s`;
  }
  if (durationMs < 3600000) {
    return `${Math.round(durationMs / 60000)}m`;
  }
  return `${Math.round(durationMs / 3600000)}h`;
}

/**
 * Timeline event item.
 */
function TimelineEvent({
  event,
  isLast,
  previousTimestamp,
}: {
  event: AuditEvent;
  isLast: boolean;
  previousTimestamp?: string;
}) {
  const config = EVENT_CONFIG[event.type] ?? {
    icon: '📝',
    color: 'bg-gray-100 border-gray-500',
    label: event.type,
  };

  const duration = previousTimestamp
    ? formatDuration(previousTimestamp, event.timestamp)
    : null;

  return (
    <div className="relative flex gap-4">
      {/* Timeline line */}
      {!isLast && (
        <div className="absolute left-5 top-10 h-full w-0.5 bg-gray-200" />
      )}

      {/* Event icon */}
      <div
        className={`relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 ${config.color}`}
      >
        <span className="text-lg">{config.icon}</span>
      </div>

      {/* Event content */}
      <div className="flex-1 pb-6">
        <div className="flex items-center gap-2">
          <h3 className="font-medium text-gray-900">{config.label}</h3>
          {duration && (
            <span className="text-xs text-gray-400">+{duration}</span>
          )}
        </div>

        <div className="mt-1 text-sm text-gray-500">
          <span>by {event.actor}</span>
          <span className="mx-2">•</span>
          <time dateTime={event.timestamp}>{formatTimestamp(event.timestamp)}</time>
        </div>

        {/* Event details */}
        {event.details && Object.keys(event.details).length > 0 && (
          <div className="mt-2 rounded bg-gray-50 p-2 text-xs">
            <dl className="grid grid-cols-2 gap-1">
              {Object.entries(event.details).map(([key, value]) => (
                <div key={key} className="flex gap-1">
                  <dt className="font-medium text-gray-600">{key}:</dt>
                  <dd className="text-gray-500">
                    {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * AuditTimeline component.
 */
export function AuditTimeline({ trail, className = '' }: AuditTimelineProps) {
  // Calculate summary statistics
  const summary = useMemo(() => {
    const events = trail.events;
    if (events.length === 0) return null;

    const firstEvent = events[0];
    const lastEvent = events[events.length - 1];
    const totalDuration = formatDuration(firstEvent.timestamp, lastEvent.timestamp);

    const taskEvents = events.filter((e) => e.type.startsWith('task_'));
    const approvalEvents = events.filter((e) => e.type.startsWith('approval_'));
    const errorEvents = events.filter(
      (e) => e.type === 'task_failed' || e.type === 'workflow_failed'
    );

    return {
      totalEvents: events.length,
      totalDuration,
      taskCount: Math.floor(taskEvents.length / 2), // started + completed pairs
      approvalCount: approvalEvents.length,
      errorCount: errorEvents.length,
    };
  }, [trail.events]);

  if (trail.events.length === 0) {
    return (
      <div className={`rounded-lg border border-gray-200 p-6 text-center ${className}`}>
        <p className="text-gray-500">No audit events found for this workflow.</p>
      </div>
    );
  }

  return (
    <div className={className}>
      {/* Summary header */}
      {summary && (
        <div className="mb-6 rounded-lg bg-gray-50 p-4">
          <h2 className="mb-2 font-semibold text-gray-900">Audit Summary</h2>
          <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-5">
            <div>
              <span className="block text-gray-500">Events</span>
              <span className="font-medium">{summary.totalEvents}</span>
            </div>
            <div>
              <span className="block text-gray-500">Duration</span>
              <span className="font-medium">{summary.totalDuration}</span>
            </div>
            <div>
              <span className="block text-gray-500">Tasks</span>
              <span className="font-medium">{summary.taskCount}</span>
            </div>
            <div>
              <span className="block text-gray-500">Approvals</span>
              <span className="font-medium">{summary.approvalCount}</span>
            </div>
            <div>
              <span className="block text-gray-500">Errors</span>
              <span className={`font-medium ${summary.errorCount > 0 ? 'text-red-600' : ''}`}>
                {summary.errorCount}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Timeline */}
      <div className="space-y-0">
        {trail.events.map((event, index) => (
          <TimelineEvent
            key={`${event.timestamp}-${event.type}-${index}`}
            event={event}
            isLast={index === trail.events.length - 1}
            previousTimestamp={index > 0 ? trail.events[index - 1].timestamp : undefined}
          />
        ))}
      </div>
    </div>
  );
}
