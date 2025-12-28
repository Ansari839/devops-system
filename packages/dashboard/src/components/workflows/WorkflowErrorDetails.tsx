/**
 * WorkflowErrorDetails Component
 *
 * T064: Displays detailed error information for a paused workflow.
 */

'use client';

import type { WorkflowError } from '@devops/core';

interface WorkflowErrorDetailsProps {
  error: WorkflowError;
  taskName?: string;
  onDismiss?: () => void;
}

/**
 * Component displaying workflow error details with resolution suggestions.
 */
export function WorkflowErrorDetails({
  error,
  taskName,
  onDismiss,
}: WorkflowErrorDetailsProps) {
  const formatDate = (isoString: string) => {
    return new Date(isoString).toLocaleString();
  };

  const getErrorSeverity = () => {
    if (!error.recoverable) return 'critical';
    return 'warning';
  };

  const getSeverityColor = () => {
    const severity = getErrorSeverity();
    return severity === 'critical' ? '#dc3545' : '#ffc107';
  };

  const getResolutionSuggestions = (): string[] => {
    const suggestions: string[] = [];

    // Based on error code patterns
    if (error.code.includes('CONN') || error.code.includes('NETWORK')) {
      suggestions.push('Check network connectivity');
      suggestions.push('Verify the target service is running');
    }

    if (error.code.includes('TIMEOUT')) {
      suggestions.push('Increase timeout settings');
      suggestions.push('Check for resource contention');
    }

    if (error.code.includes('AUTH') || error.code.includes('PERMISSION')) {
      suggestions.push('Verify credentials are correct');
      suggestions.push('Check IAM policies');
    }

    if (error.code.includes('BUILD') || error.code.includes('DEPLOY')) {
      suggestions.push('Review build/deploy logs');
      suggestions.push('Check configuration files');
    }

    if (suggestions.length === 0) {
      suggestions.push('Review the error details');
      suggestions.push('Check system logs for more information');
    }

    return suggestions;
  };

  return (
    <div
      style={{
        border: `2px solid ${getSeverityColor()}`,
        borderRadius: '8px',
        padding: '16px',
        backgroundColor: error.recoverable ? '#fff3cd' : '#f8d7da',
        marginBottom: '16px',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '12px',
        }}
      >
        <div>
          <span
            style={{
              backgroundColor: getSeverityColor(),
              color: error.recoverable ? '#000' : '#fff',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 'bold',
              marginRight: '8px',
            }}
          >
            {error.recoverable ? 'RECOVERABLE' : 'NON-RECOVERABLE'}
          </span>
          <span
            style={{
              backgroundColor: '#6c757d',
              color: '#fff',
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '12px',
            }}
          >
            {error.code}
          </span>
        </div>
        {onDismiss && (
          <button
            onClick={onDismiss}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '20px',
              cursor: 'pointer',
              color: '#666',
            }}
            aria-label="Dismiss"
          >
            &times;
          </button>
        )}
      </div>

      {/* Error Message */}
      <div style={{ marginBottom: '16px' }}>
        <div style={{ fontWeight: 'bold', marginBottom: '4px', color: '#333' }}>
          Error Message
        </div>
        <div
          style={{
            backgroundColor: 'rgba(0,0,0,0.05)',
            padding: '12px',
            borderRadius: '4px',
            fontFamily: 'monospace',
            fontSize: '14px',
          }}
        >
          {error.message}
        </div>
      </div>

      {/* Error Details */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div>
          <div style={{ fontSize: '12px', color: '#666', marginBottom: '2px' }}>
            Failed Task
          </div>
          <div style={{ fontFamily: 'monospace', fontSize: '14px' }}>
            {taskName || error.taskId}
          </div>
        </div>
        <div>
          <div style={{ fontSize: '12px', color: '#666', marginBottom: '2px' }}>
            Occurred At
          </div>
          <div style={{ fontSize: '14px' }}>{formatDate(error.timestamp)}</div>
        </div>
      </div>

      {/* Resolution Suggestions */}
      <div>
        <div style={{ fontWeight: 'bold', marginBottom: '8px', color: '#333' }}>
          Suggested Actions
        </div>
        <ul style={{ margin: 0, paddingLeft: '20px' }}>
          {getResolutionSuggestions().map((suggestion, index) => (
            <li key={index} style={{ marginBottom: '4px' }}>
              {suggestion}
            </li>
          ))}
        </ul>
      </div>

      {/* Action Hint */}
      {error.recoverable && (
        <div
          style={{
            marginTop: '16px',
            padding: '12px',
            backgroundColor: 'rgba(0,0,0,0.05)',
            borderRadius: '4px',
            fontSize: '14px',
          }}
        >
          <strong>Next Step:</strong> After resolving the issue, you can resume
          the workflow to continue from where it left off.
        </div>
      )}
    </div>
  );
}
