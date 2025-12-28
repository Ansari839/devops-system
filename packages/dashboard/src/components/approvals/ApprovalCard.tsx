/**
 * ApprovalCard Component
 *
 * T052: Displays a single approval request with actions.
 */

'use client';

import { useState } from 'react';
import type { Approval } from '@devops/core';

interface ApprovalCardProps {
  approval: Approval;
  onDecision: (
    approvalId: string,
    decision: 'approve' | 'reject',
    comments?: string
  ) => Promise<void>;
  disabled?: boolean;
}

/**
 * Card component for displaying and acting on approval requests.
 */
export function ApprovalCard({ approval, onDecision, disabled = false }: ApprovalCardProps) {
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleDecision = async (decision: 'approve' | 'reject') => {
    setLoading(true);
    setError(null);

    try {
      await onDecision(approval.id, decision, comments || undefined);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to process decision');
    } finally {
      setLoading(false);
    }
  };

  const formatDate = (isoString: string) => {
    return new Date(isoString).toLocaleString();
  };

  const getTimeRemaining = () => {
    const requestedAt = new Date(approval.requestedAt).getTime();
    const expiresAt = requestedAt + approval.timeoutSeconds * 1000;
    const remaining = expiresAt - Date.now();

    if (remaining <= 0) return 'Expired';

    const hours = Math.floor(remaining / (1000 * 60 * 60));
    const minutes = Math.floor((remaining % (1000 * 60 * 60)) / (1000 * 60));

    if (hours > 0) return `${hours}h ${minutes}m remaining`;
    return `${minutes}m remaining`;
  };

  const getGateTypeLabel = (gateType: string) => {
    const labels: Record<string, string> = {
      production_deploy: 'Production Deploy',
      infrastructure_destroy: 'Infrastructure Destroy',
      secrets_rotation: 'Secrets Rotation',
      database_migration: 'Database Migration',
      pr_merge: 'PR Merge',
      workflow_resume: 'Workflow Resume',
    };
    return labels[gateType] || gateType;
  };

  const getRoleLabel = (role: string) => {
    const labels: Record<string, string> = {
      platform_owner: 'Platform Owner',
      orchestrator_approver: 'Orchestrator Approver',
      operator: 'Operator',
      observer: 'Observer',
    };
    return labels[role] || role;
  };

  const isPending = approval.status === 'pending';

  return (
    <div
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: '8px',
        padding: '16px',
        marginBottom: '16px',
        backgroundColor: approval.escalated ? '#fff3cd' : '#fff',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '12px' }}>
        <div>
          <span
            style={{
              backgroundColor: isPending ? '#007bff' : '#6c757d',
              color: 'white',
              padding: '2px 8px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 'bold',
            }}
          >
            {approval.status.toUpperCase()}
          </span>
          {approval.escalated && (
            <span
              style={{
                backgroundColor: '#dc3545',
                color: 'white',
                padding: '2px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                marginLeft: '8px',
              }}
            >
              ESCALATED
            </span>
          )}
        </div>
        <div style={{ fontSize: '12px', color: '#666' }}>{getTimeRemaining()}</div>
      </div>

      {/* Details */}
      <div style={{ marginBottom: '12px' }}>
        <div style={{ marginBottom: '8px' }}>
          <strong>Gate Type:</strong> {getGateTypeLabel(approval.gateType)}
        </div>
        <div style={{ marginBottom: '8px' }}>
          <strong>Required Role:</strong> {getRoleLabel(approval.requiredRole)}
        </div>
        <div style={{ marginBottom: '8px' }}>
          <strong>Workflow:</strong>{' '}
          <code style={{ backgroundColor: '#f5f5f5', padding: '2px 4px' }}>
            {approval.workflowId}
          </code>
        </div>
        <div style={{ marginBottom: '8px' }}>
          <strong>Task:</strong>{' '}
          <code style={{ backgroundColor: '#f5f5f5', padding: '2px 4px' }}>{approval.taskId}</code>
        </div>
        <div style={{ fontSize: '12px', color: '#666' }}>
          Requested: {formatDate(approval.requestedAt)}
        </div>
      </div>

      {/* Decision info if already decided */}
      {!isPending && approval.decidedBy && (
        <div
          style={{
            backgroundColor: '#f8f9fa',
            padding: '12px',
            borderRadius: '4px',
            marginBottom: '12px',
          }}
        >
          <div>
            <strong>Decision:</strong> {approval.decision}
          </div>
          <div>
            <strong>Decided by:</strong> {approval.decidedBy}
          </div>
          {approval.decidedAt && (
            <div>
              <strong>Decided at:</strong> {formatDate(approval.decidedAt)}
            </div>
          )}
          {approval.comments && (
            <div>
              <strong>Comments:</strong> {approval.comments}
            </div>
          )}
        </div>
      )}

      {/* Actions for pending approvals */}
      {isPending && (
        <>
          <div style={{ marginBottom: '12px' }}>
            <label htmlFor={`comments-${approval.id}`} style={{ display: 'block', marginBottom: '4px' }}>
              Comments (optional):
            </label>
            <textarea
              id={`comments-${approval.id}`}
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              disabled={disabled || loading}
              style={{
                width: '100%',
                padding: '8px',
                borderRadius: '4px',
                border: '1px solid #ccc',
                minHeight: '60px',
                resize: 'vertical',
              }}
              placeholder="Add any notes or justification..."
            />
          </div>

          {error && (
            <div
              style={{
                backgroundColor: '#f8d7da',
                color: '#721c24',
                padding: '8px',
                borderRadius: '4px',
                marginBottom: '12px',
              }}
            >
              {error}
            </div>
          )}

          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              onClick={() => handleDecision('approve')}
              disabled={disabled || loading}
              style={{
                flex: 1,
                padding: '8px 16px',
                backgroundColor: loading ? '#ccc' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: disabled || loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Processing...' : 'Approve'}
            </button>
            <button
              onClick={() => handleDecision('reject')}
              disabled={disabled || loading}
              style={{
                flex: 1,
                padding: '8px 16px',
                backgroundColor: loading ? '#ccc' : '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '4px',
                cursor: disabled || loading ? 'not-allowed' : 'pointer',
              }}
            >
              {loading ? 'Processing...' : 'Reject'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
