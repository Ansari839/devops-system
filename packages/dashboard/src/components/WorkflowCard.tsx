/**
 * WorkflowCard Component
 *
 * T128: Displays a single workflow summary card.
 */

'use client';

import type { Workflow } from '@devops/core';

interface WorkflowCardProps {
  workflow: Workflow;
  onClick?: () => void;
  compact?: boolean;
}

const STATUS_COLORS: Record<string, string> = {
  pending: '#6c757d',
  running: '#007bff',
  paused: '#ffc107',
  completed: '#28a745',
  failed: '#dc3545',
  aborted: '#6c757d',
};

export function WorkflowCard({ workflow, onClick, compact = false }: WorkflowCardProps) {
  const statusColor = STATUS_COLORS[workflow.status] || '#6c757d';
  const hasError = workflow.error !== null;

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleString();
  };

  const formatDuration = (start: string, end?: string) => {
    const startTime = new Date(start).getTime();
    const endTime = end ? new Date(end).getTime() : Date.now();
    const durationMs = endTime - startTime;

    if (durationMs < 1000) return 'Just now';
    if (durationMs < 60000) return `${Math.floor(durationMs / 1000)}s`;
    if (durationMs < 3600000) return `${Math.floor(durationMs / 60000)}m`;
    return `${Math.floor(durationMs / 3600000)}h ${Math.floor((durationMs % 3600000) / 60000)}m`;
  };

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyPress={onClick ? (e) => e.key === 'Enter' && onClick() : undefined}
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: '8px',
        padding: compact ? '12px' : '16px',
        cursor: onClick ? 'pointer' : 'default',
        backgroundColor: hasError ? '#fff3cd' : '#fff',
        transition: 'box-shadow 0.2s, transform 0.1s',
      }}
      onMouseEnter={(e) => {
        if (onClick) {
          e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
        }
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'none';
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
        }}
      >
        {/* Left side - Name and metadata */}
        <div style={{ flex: 1 }}>
          <div
            style={{
              fontWeight: 'bold',
              fontSize: compact ? '14px' : '16px',
              marginBottom: '4px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {workflow.name}
            {hasError && (
              <span
                style={{
                  backgroundColor: '#dc3545',
                  color: '#fff',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '10px',
                  fontWeight: 'bold',
                }}
              >
                ERROR
              </span>
            )}
          </div>

          <div
            style={{
              fontSize: '12px',
              color: '#666',
              display: 'flex',
              gap: '8px',
              flexWrap: 'wrap',
            }}
          >
            <span
              style={{
                backgroundColor: '#e9ecef',
                padding: '2px 6px',
                borderRadius: '4px',
              }}
            >
              {workflow.environment}
            </span>
            <span>{workflow.branch}</span>
            <span>&bull;</span>
            <span title={formatDate(workflow.startedAt)}>
              {formatDuration(workflow.startedAt, workflow.completedAt ?? undefined)}
            </span>
            {workflow.initiatedBy && (
              <>
                <span>&bull;</span>
                <span>by {workflow.initiatedBy}</span>
              </>
            )}
          </div>
        </div>

        {/* Right side - Status badge */}
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
          {workflow.status === 'running' && (
            <span
              style={{
                display: 'inline-block',
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: statusColor,
                animation: 'pulse 1.5s infinite',
              }}
            />
          )}
          <span
            style={{
              backgroundColor: statusColor,
              color: workflow.status === 'paused' ? '#000' : '#fff',
              padding: '4px 12px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 'bold',
              textTransform: 'uppercase',
            }}
          >
            {workflow.status}
          </span>
        </div>
      </div>

      {/* Error message preview */}
      {hasError && workflow.error && !compact && (
        <div
          style={{
            marginTop: '12px',
            padding: '8px',
            backgroundColor: 'rgba(0,0,0,0.05)',
            borderRadius: '4px',
            fontSize: '13px',
            fontFamily: 'monospace',
            color: '#721c24',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          [{workflow.error.code}] {workflow.error.message}
        </div>
      )}

      {/* Pulse animation styles */}
      <style jsx>{`
        @keyframes pulse {
          0%,
          100% {
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
        }
      `}</style>
    </div>
  );
}
