/**
 * WorkflowDetail Component
 *
 * T129: Displays detailed information about a workflow.
 */

'use client';

import type { Workflow, Task } from '@devops/core';
import { TaskTimeline } from './TaskTimeline';
import { WorkflowErrorDetails } from './workflows/WorkflowErrorDetails';

interface WorkflowDetailProps {
  workflow: Workflow;
  tasks: Task[];
  onStart?: () => void;
  onPause?: () => void;
  onResume?: () => void;
  onAbort?: () => void;
  loading?: boolean;
}

const STATUS_COLORS: Record<string, string> = {
  pending: '#6c757d',
  running: '#007bff',
  paused: '#ffc107',
  completed: '#28a745',
  failed: '#dc3545',
  aborted: '#6c757d',
};

export function WorkflowDetail({
  workflow,
  tasks,
  onStart,
  onPause,
  onResume,
  onAbort,
  loading,
}: WorkflowDetailProps) {
  const statusColor = STATUS_COLORS[workflow.status] || '#6c757d';
  const hasError = workflow.error !== null;

  const canStart = workflow.status === 'pending';
  const canPause = workflow.status === 'running';
  const canResume = workflow.status === 'paused';
  const canAbort = !['completed', 'failed', 'aborted'].includes(workflow.status);

  const formatDate = (isoString: string) => {
    return new Date(isoString).toLocaleString();
  };

  const calculateDuration = () => {
    const start = new Date(workflow.startedAt).getTime();
    const end = workflow.completedAt
      ? new Date(workflow.completedAt).getTime()
      : Date.now();

    const durationMs = end - start;
    const seconds = Math.floor((durationMs / 1000) % 60);
    const minutes = Math.floor((durationMs / (1000 * 60)) % 60);
    const hours = Math.floor(durationMs / (1000 * 60 * 60));

    if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
    if (minutes > 0) return `${minutes}m ${seconds}s`;
    return `${seconds}s`;
  };

  const taskStats = {
    total: tasks.length,
    completed: tasks.filter(t => t.status === 'success').length,
    failed: tasks.filter(t => t.status === 'failure').length,
    pending: tasks.filter(t => t.status === 'pending' || t.status === 'waiting').length,
    running: tasks.filter(t => t.status === 'running').length,
  };

  return (
    <div>
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '24px',
        }}
      >
        <div>
          <h1 style={{ margin: 0, marginBottom: '8px' }}>{workflow.name}</h1>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span
              style={{
                backgroundColor: statusColor,
                color: workflow.status === 'paused' ? '#000' : '#fff',
                padding: '4px 12px',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: 'bold',
                textTransform: 'uppercase',
              }}
            >
              {workflow.status}
            </span>
            <span
              style={{
                backgroundColor: '#e9ecef',
                padding: '4px 12px',
                borderRadius: '4px',
                fontSize: '14px',
              }}
            >
              {workflow.environment}
            </span>
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {canStart && onStart && (
            <button
              onClick={onStart}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#28a745',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              Start
            </button>
          )}
          {canPause && onPause && (
            <button
              onClick={onPause}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#ffc107',
                color: '#000',
                border: 'none',
                borderRadius: '4px',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              Pause
            </button>
          )}
          {canResume && onResume && (
            <button
              onClick={onResume}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#28a745',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              Resume
            </button>
          )}
          {canAbort && onAbort && (
            <button
              onClick={onAbort}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#dc3545',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              Abort
            </button>
          )}
        </div>
      </div>

      {/* Error section */}
      {hasError && workflow.error && (
        <WorkflowErrorDetails
          error={workflow.error}
          taskName={tasks.find(t => t.id === workflow.error?.taskId)?.type}
        />
      )}

      {/* Info grid */}
      <div
        style={{
          backgroundColor: '#f8f9fa',
          padding: '16px',
          borderRadius: '8px',
          marginBottom: '24px',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '16px',
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#666' }}>Workflow ID</div>
            <div style={{ fontFamily: 'monospace', fontSize: '13px' }}>
              {workflow.id}
            </div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#666' }}>Branch</div>
            <div>{workflow.branch}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#666' }}>Initiated By</div>
            <div>{workflow.initiatedBy}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#666' }}>Started At</div>
            <div>{formatDate(workflow.startedAt)}</div>
          </div>
          {workflow.completedAt && (
            <div>
              <div style={{ fontSize: '12px', color: '#666' }}>Completed At</div>
              <div>{formatDate(workflow.completedAt)}</div>
            </div>
          )}
          <div>
            <div style={{ fontSize: '12px', color: '#666' }}>Duration</div>
            <div>{calculateDuration()}</div>
          </div>
        </div>
      </div>

      {/* Task progress */}
      <div
        style={{
          marginBottom: '24px',
          padding: '16px',
          backgroundColor: '#f8f9fa',
          borderRadius: '8px',
        }}
      >
        <div style={{ marginBottom: '12px', fontWeight: 'bold' }}>Task Progress</div>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <span>
            <strong>{taskStats.completed}</strong> / {taskStats.total} completed
          </span>
          {taskStats.running > 0 && (
            <span style={{ color: '#007bff' }}>
              {taskStats.running} running
            </span>
          )}
          {taskStats.failed > 0 && (
            <span style={{ color: '#dc3545' }}>
              {taskStats.failed} failed
            </span>
          )}
          {taskStats.pending > 0 && (
            <span style={{ color: '#6c757d' }}>
              {taskStats.pending} pending
            </span>
          )}
        </div>

        {/* Progress bar */}
        <div
          style={{
            marginTop: '12px',
            height: '8px',
            backgroundColor: '#e9ecef',
            borderRadius: '4px',
            overflow: 'hidden',
            display: 'flex',
          }}
        >
          {taskStats.completed > 0 && (
            <div
              style={{
                width: `${(taskStats.completed / taskStats.total) * 100}%`,
                backgroundColor: '#28a745',
              }}
            />
          )}
          {taskStats.running > 0 && (
            <div
              style={{
                width: `${(taskStats.running / taskStats.total) * 100}%`,
                backgroundColor: '#007bff',
              }}
            />
          )}
          {taskStats.failed > 0 && (
            <div
              style={{
                width: `${(taskStats.failed / taskStats.total) * 100}%`,
                backgroundColor: '#dc3545',
              }}
            />
          )}
        </div>
      </div>

      {/* Task timeline */}
      <div>
        <h2 style={{ marginBottom: '16px' }}>Tasks</h2>
        <TaskTimeline
          tasks={tasks}
          currentTaskId={workflow.currentTask ?? undefined}
        />
      </div>
    </div>
  );
}
