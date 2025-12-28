/**
 * TaskTimeline Component
 *
 * T130: Displays a timeline of tasks with status indicators.
 */

'use client';

import type { Task } from '@devops/core';

interface TaskTimelineProps {
  tasks: Task[];
  currentTaskId?: string;
  onTaskClick?: (task: Task) => void;
}

const TASK_STATUS_COLORS: Record<string, string> = {
  pending: '#6c757d',
  waiting: '#17a2b8',
  running: '#007bff',
  success: '#28a745',
  failure: '#dc3545',
  skipped: '#adb5bd',
};

const TASK_STATUS_ICONS: Record<string, string> = {
  pending: '○',
  waiting: '◷',
  running: '◉',
  success: '✓',
  failure: '✗',
  skipped: '—',
};

export function TaskTimeline({
  tasks,
  currentTaskId,
  onTaskClick,
}: TaskTimelineProps) {
  const formatDuration = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}m ${seconds}s`;
  };

  const formatTime = (isoString: string) => {
    return new Date(isoString).toLocaleTimeString();
  };

  return (
    <div>
      {tasks.map((task, index) => {
        const isFirst = index === 0;
        const isLast = index === tasks.length - 1;
        const isCurrent = task.id === currentTaskId;
        const statusColor = TASK_STATUS_COLORS[task.status] || '#6c757d';
        const statusIcon = TASK_STATUS_ICONS[task.status] || '○';

        return (
          <div
            key={task.id}
            onClick={() => onTaskClick?.(task)}
            role={onTaskClick ? 'button' : undefined}
            tabIndex={onTaskClick ? 0 : undefined}
            style={{
              display: 'flex',
              alignItems: 'stretch',
              padding: '12px',
              backgroundColor: isCurrent ? '#e7f1ff' : '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: isFirst && isLast
                ? '8px'
                : isFirst
                ? '8px 8px 0 0'
                : isLast
                ? '0 0 8px 8px'
                : '0',
              borderBottom: isLast ? '1px solid #e0e0e0' : 'none',
              marginTop: isFirst ? 0 : '-1px',
              cursor: onTaskClick ? 'pointer' : 'default',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (onTaskClick && !isCurrent) {
                e.currentTarget.style.backgroundColor = '#f8f9fa';
              }
            }}
            onMouseLeave={(e) => {
              if (onTaskClick && !isCurrent) {
                e.currentTarget.style.backgroundColor = '#fff';
              }
            }}
          >
            {/* Timeline connector */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                marginRight: '16px',
                width: '24px',
              }}
            >
              {/* Top line */}
              {!isFirst && (
                <div
                  style={{
                    width: '2px',
                    height: '12px',
                    backgroundColor: '#e0e0e0',
                    marginBottom: '4px',
                  }}
                />
              )}

              {/* Status circle */}
              <div
                style={{
                  width: '24px',
                  height: '24px',
                  borderRadius: '50%',
                  backgroundColor: statusColor,
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: task.status === 'running' ? '12px' : '14px',
                  fontWeight: 'bold',
                  flexShrink: 0,
                  animation: task.status === 'running' ? 'pulse 1.5s infinite' : 'none',
                }}
              >
                {statusIcon}
              </div>

              {/* Bottom line */}
              {!isLast && (
                <div
                  style={{
                    width: '2px',
                    flex: 1,
                    minHeight: '12px',
                    backgroundColor: '#e0e0e0',
                    marginTop: '4px',
                  }}
                />
              )}
            </div>

            {/* Task content */}
            <div style={{ flex: 1 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div>
                  <div
                    style={{
                      fontWeight: 'bold',
                      fontSize: '14px',
                      marginBottom: '4px',
                    }}
                  >
                    {task.type}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666' }}>
                    Agent: <span style={{ fontWeight: 500 }}>{task.agent}</span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <span
                    style={{
                      backgroundColor: statusColor,
                      color: '#fff',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 'bold',
                      textTransform: 'uppercase',
                    }}
                  >
                    {task.status}
                  </span>
                  {task.durationMs && (
                    <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                      {formatDuration(task.durationMs)}
                    </div>
                  )}
                </div>
              </div>

              {/* Task times */}
              {(task.startedAt || task.completedAt) && (
                <div
                  style={{
                    marginTop: '8px',
                    fontSize: '11px',
                    color: '#888',
                    display: 'flex',
                    gap: '16px',
                  }}
                >
                  {task.startedAt && (
                    <span>Started: {formatTime(task.startedAt)}</span>
                  )}
                  {task.completedAt && (
                    <span>Completed: {formatTime(task.completedAt)}</span>
                  )}
                </div>
              )}

              {/* Approval info */}
              {task.status === 'waiting' && task.approvalId && (
                <div
                  style={{
                    marginTop: '8px',
                    padding: '8px',
                    backgroundColor: '#fff3cd',
                    borderRadius: '4px',
                    fontSize: '12px',
                    color: '#856404',
                  }}
                >
                  Waiting for approval
                </div>
              )}

              {/* Retry info */}
              {task.retryCount > 0 && (
                <div
                  style={{
                    marginTop: '8px',
                    fontSize: '11px',
                    color: '#dc3545',
                  }}
                >
                  Retried {task.retryCount} time{task.retryCount !== 1 ? 's' : ''}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {/* Pulse animation */}
      <style jsx>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
      `}</style>
    </div>
  );
}
