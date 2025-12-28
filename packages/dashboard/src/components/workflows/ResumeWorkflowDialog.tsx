/**
 * ResumeWorkflowDialog Component
 *
 * T065: Dialog for resuming a paused workflow with comments.
 */

'use client';

import { useState } from 'react';
import type { Workflow } from '@devops/core';

interface ResumeWorkflowDialogProps {
  workflow: Workflow;
  isOpen: boolean;
  onClose: () => void;
  onResume: (comments?: string) => Promise<void>;
}

/**
 * Dialog component for resuming a paused workflow.
 */
export function ResumeWorkflowDialog({
  workflow,
  isOpen,
  onClose,
  onResume,
}: ResumeWorkflowDialogProps) {
  const [comments, setComments] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleResume = async () => {
    setLoading(true);
    setError(null);

    try {
      await onResume(comments || undefined);
      setComments('');
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to resume workflow');
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setComments('');
    setError(null);
    onClose();
  };

  const isRecoverable = workflow.error?.recoverable ?? true;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={handleCancel}
    >
      <div
        style={{
          backgroundColor: '#fff',
          borderRadius: '8px',
          padding: '24px',
          maxWidth: '500px',
          width: '90%',
          maxHeight: '90vh',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ marginBottom: '16px' }}>
          <h2 style={{ margin: 0, marginBottom: '8px' }}>Resume Workflow</h2>
          <div style={{ color: '#666', fontSize: '14px' }}>
            {workflow.name}
          </div>
        </div>

        {/* Non-recoverable warning */}
        {!isRecoverable && (
          <div
            style={{
              backgroundColor: '#f8d7da',
              color: '#721c24',
              padding: '12px',
              borderRadius: '4px',
              marginBottom: '16px',
            }}
          >
            <strong>Warning:</strong> This workflow has a non-recoverable error.
            Resuming may not be possible until the underlying issue is resolved.
          </div>
        )}

        {/* Error details summary */}
        {workflow.error && (
          <div
            style={{
              backgroundColor: '#f8f9fa',
              padding: '12px',
              borderRadius: '4px',
              marginBottom: '16px',
            }}
          >
            <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
              Current Error
            </div>
            <div style={{ fontFamily: 'monospace', fontSize: '13px' }}>
              [{workflow.error.code}] {workflow.error.message}
            </div>
          </div>
        )}

        {/* Resume confirmation */}
        <div style={{ marginBottom: '16px' }}>
          <p style={{ margin: '0 0 12px 0' }}>
            Are you sure you want to resume this workflow? It will continue
            execution from the task where it was paused.
          </p>

          {workflow.currentTask && (
            <div style={{ fontSize: '14px', color: '#666' }}>
              <strong>Resume from:</strong>{' '}
              <code style={{ backgroundColor: '#f5f5f5', padding: '2px 4px' }}>
                {workflow.currentTask}
              </code>
            </div>
          )}
        </div>

        {/* Comments */}
        <div style={{ marginBottom: '16px' }}>
          <label
            htmlFor="resume-comments"
            style={{
              display: 'block',
              marginBottom: '4px',
              fontWeight: 'bold',
            }}
          >
            Comments (optional)
          </label>
          <textarea
            id="resume-comments"
            value={comments}
            onChange={(e) => setComments(e.target.value)}
            disabled={loading}
            placeholder="Describe what was done to resolve the issue..."
            style={{
              width: '100%',
              padding: '8px',
              borderRadius: '4px',
              border: '1px solid #ccc',
              minHeight: '80px',
              resize: 'vertical',
              boxSizing: 'border-box',
            }}
          />
          <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
            Comments will be recorded in the audit log.
          </div>
        </div>

        {/* Error message */}
        {error && (
          <div
            style={{
              backgroundColor: '#f8d7da',
              color: '#721c24',
              padding: '12px',
              borderRadius: '4px',
              marginBottom: '16px',
            }}
          >
            {error}
          </div>
        )}

        {/* Actions */}
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button
            onClick={handleCancel}
            disabled={loading}
            style={{
              padding: '8px 16px',
              backgroundColor: '#fff',
              border: '1px solid #ccc',
              borderRadius: '4px',
              cursor: loading ? 'not-allowed' : 'pointer',
            }}
          >
            Cancel
          </button>
          <button
            onClick={handleResume}
            disabled={loading || !isRecoverable}
            style={{
              padding: '8px 16px',
              backgroundColor: loading || !isRecoverable ? '#ccc' : '#28a745',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: loading || !isRecoverable ? 'not-allowed' : 'pointer',
            }}
          >
            {loading ? 'Resuming...' : 'Resume Workflow'}
          </button>
        </div>
      </div>
    </div>
  );
}
