/**
 * ApprovalQueue Component
 *
 * T051: Displays a list of pending approval requests.
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Approval } from '@devops/core';
import { ApprovalCard } from './ApprovalCard';

interface ApprovalQueueProps {
  /** Filter approvals by workflow ID */
  workflowId?: string;
  /** Polling interval in ms (default: 5000) */
  pollIntervalMs?: number;
  /** Callback when an approval is decided */
  onApprovalDecided?: (approval: Approval) => void;
}

/**
 * Queue component displaying pending approval requests.
 */
export function ApprovalQueue({
  workflowId,
  pollIntervalMs = 5000,
  onApprovalDecided,
}: ApprovalQueueProps) {
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchApprovals = useCallback(async () => {
    try {
      const response = await fetch('/api/approvals');
      if (!response.ok) {
        throw new Error('Failed to fetch approvals');
      }

      let data: Approval[] = await response.json();

      // Filter by workflow if specified
      if (workflowId) {
        data = data.filter((a) => a.workflowId === workflowId);
      }

      // Sort by escalated first, then by requestedAt
      data.sort((a, b) => {
        if (a.escalated !== b.escalated) {
          return a.escalated ? -1 : 1;
        }
        return new Date(a.requestedAt).getTime() - new Date(b.requestedAt).getTime();
      });

      setApprovals(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load approvals');
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  useEffect(() => {
    fetchApprovals();

    // Poll for updates
    const interval = setInterval(fetchApprovals, pollIntervalMs);

    return () => clearInterval(interval);
  }, [fetchApprovals, pollIntervalMs]);

  const handleDecision = async (
    approvalId: string,
    decision: 'approve' | 'reject',
    comments?: string
  ) => {
    const response = await fetch(`/api/approvals/${approvalId}/decide`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ decision, comments }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Failed to process decision');
    }

    const updatedApproval: Approval = await response.json();

    // Update local state
    setApprovals((prev) => prev.filter((a) => a.id !== approvalId));

    // Notify parent
    if (onApprovalDecided) {
      onApprovalDecided(updatedApproval);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '20px', textAlign: 'center' }}>
        Loading approvals...
      </div>
    );
  }

  if (error) {
    return (
      <div
        style={{
          padding: '20px',
          backgroundColor: '#f8d7da',
          color: '#721c24',
          borderRadius: '4px',
        }}
      >
        Error: {error}
        <button
          onClick={fetchApprovals}
          style={{
            marginLeft: '10px',
            padding: '4px 8px',
            cursor: 'pointer',
          }}
        >
          Retry
        </button>
      </div>
    );
  }

  if (approvals.length === 0) {
    return (
      <div
        style={{
          padding: '40px',
          textAlign: 'center',
          color: '#666',
          backgroundColor: '#f8f9fa',
          borderRadius: '8px',
        }}
      >
        <div style={{ fontSize: '24px', marginBottom: '8px' }}>No pending approvals</div>
        <div>All clear! No approval requests require your attention.</div>
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px',
        }}
      >
        <div style={{ fontWeight: 'bold' }}>
          {approvals.length} pending approval{approvals.length !== 1 ? 's' : ''}
        </div>
        <button
          onClick={fetchApprovals}
          style={{
            padding: '4px 12px',
            backgroundColor: '#fff',
            border: '1px solid #ccc',
            borderRadius: '4px',
            cursor: 'pointer',
          }}
        >
          Refresh
        </button>
      </div>

      {approvals.map((approval) => (
        <ApprovalCard
          key={approval.id}
          approval={approval}
          onDecision={handleDecision}
        />
      ))}
    </div>
  );
}
