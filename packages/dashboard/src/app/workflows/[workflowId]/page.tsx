/**
 * Workflow Detail Page
 *
 * T066: Displays workflow details with error state handling.
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import type { Workflow, Task } from '@devops/core';
import { WorkflowErrorDetails } from '@/components/workflows/WorkflowErrorDetails';
import { ResumeWorkflowDialog } from '@/components/workflows/ResumeWorkflowDialog';

export default function WorkflowDetailPage() {
  const params = useParams();
  const router = useRouter();
  const workflowId = params.workflowId as string;

  const [workflow, setWorkflow] = useState<Workflow | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showResumeDialog, setShowResumeDialog] = useState(false);

  const fetchWorkflow = useCallback(async () => {
    try {
      const [workflowRes, tasksRes] = await Promise.all([
        fetch(`/api/workflows/${workflowId}`),
        fetch(`/api/workflows/${workflowId}/tasks`),
      ]);

      if (!workflowRes.ok) {
        throw new Error('Failed to load workflow');
      }

      const workflowData = await workflowRes.json();
      setWorkflow(workflowData);

      if (tasksRes.ok) {
        const tasksData = await tasksRes.json();
        setTasks(tasksData);
      }

      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load workflow');
    } finally {
      setLoading(false);
    }
  }, [workflowId]);

  useEffect(() => {
    fetchWorkflow();

    // Poll for updates
    const interval = setInterval(fetchWorkflow, 5000);
    return () => clearInterval(interval);
  }, [fetchWorkflow]);

  const handleStart = async () => {
    try {
      const response = await fetch(`/api/workflows/${workflowId}/start`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to start workflow');
      }

      await fetchWorkflow();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to start workflow');
    }
  };

  const handlePause = async () => {
    try {
      const response = await fetch(`/api/workflows/${workflowId}/pause`, {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to pause workflow');
      }

      await fetchWorkflow();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to pause workflow');
    }
  };

  const handleResume = async (comments?: string) => {
    const response = await fetch(`/api/workflows/${workflowId}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ comments }),
    });

    if (!response.ok) {
      const errorData = await response.json();
      throw new Error(errorData.message || 'Failed to resume workflow');
    }

    await fetchWorkflow();
  };

  const handleAbort = async () => {
    const reason = window.prompt('Enter reason for aborting:');
    if (!reason) return;

    try {
      const response = await fetch(`/api/workflows/${workflowId}/abort`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      });

      if (!response.ok) {
        throw new Error('Failed to abort workflow');
      }

      await fetchWorkflow();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to abort workflow');
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      pending: '#6c757d',
      running: '#007bff',
      paused: '#ffc107',
      completed: '#28a745',
      failed: '#dc3545',
      aborted: '#6c757d',
    };
    return colors[status] || '#6c757d';
  };

  const getTaskStatusColor = (status: string) => {
    const colors: Record<string, string> = {
      pending: '#6c757d',
      waiting: '#17a2b8',
      running: '#007bff',
      success: '#28a745',
      failure: '#dc3545',
      skipped: '#adb5bd',
    };
    return colors[status] || '#6c757d';
  };

  if (loading) {
    return (
      <main style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px' }}>
        <p>Loading workflow...</p>
      </main>
    );
  }

  if (!workflow) {
    return (
      <main style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px' }}>
        <p>Workflow not found</p>
        <button onClick={() => router.push('/workflows')}>
          Back to Workflows
        </button>
      </main>
    );
  }

  const isPaused = workflow.status === 'paused';
  const hasError = workflow.error !== null;
  const canStart = workflow.status === 'pending';
  const canPause = workflow.status === 'running';
  const canResume = isPaused;
  const canAbort = !['completed', 'failed', 'aborted'].includes(workflow.status);

  return (
    <main style={{ maxWidth: '1000px', margin: '0 auto', padding: '20px' }}>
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
          <button
            onClick={() => router.push('/workflows')}
            style={{
              background: 'none',
              border: 'none',
              color: '#007bff',
              cursor: 'pointer',
              padding: 0,
              marginBottom: '8px',
            }}
          >
            &larr; Back to Workflows
          </button>
          <h1 style={{ margin: 0, marginBottom: '8px' }}>{workflow.name}</h1>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span
              style={{
                backgroundColor: getStatusColor(workflow.status),
                color: '#fff',
                padding: '4px 12px',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: 'bold',
              }}
            >
              {workflow.status.toUpperCase()}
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

        {/* Actions */}
        <div style={{ display: 'flex', gap: '8px' }}>
          {canStart && (
            <button
              onClick={handleStart}
              style={{
                padding: '8px 16px',
                backgroundColor: '#28a745',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Start
            </button>
          )}
          {canPause && (
            <button
              onClick={handlePause}
              style={{
                padding: '8px 16px',
                backgroundColor: '#ffc107',
                color: '#000',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Pause
            </button>
          )}
          {canResume && (
            <button
              onClick={() => setShowResumeDialog(true)}
              style={{
                padding: '8px 16px',
                backgroundColor: '#28a745',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Resume
            </button>
          )}
          {canAbort && (
            <button
              onClick={handleAbort}
              style={{
                padding: '8px 16px',
                backgroundColor: '#dc3545',
                color: '#fff',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
              }}
            >
              Abort
            </button>
          )}
        </div>
      </div>

      {/* Error Display */}
      {hasError && workflow.error && (
        <WorkflowErrorDetails
          error={workflow.error}
          taskName={tasks.find((t) => t.id === workflow.error?.taskId)?.type}
        />
      )}

      {/* General Error */}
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

      {/* Workflow Details */}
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
            <div>{new Date(workflow.startedAt).toLocaleString()}</div>
          </div>
          {workflow.completedAt && (
            <div>
              <div style={{ fontSize: '12px', color: '#666' }}>Completed At</div>
              <div>{new Date(workflow.completedAt).toLocaleString()}</div>
            </div>
          )}
        </div>
      </div>

      {/* Tasks */}
      <h2 style={{ marginBottom: '16px' }}>Tasks</h2>
      <div>
        {tasks.map((task, index) => (
          <div
            key={task.id}
            style={{
              display: 'flex',
              alignItems: 'center',
              padding: '12px',
              backgroundColor:
                task.id === workflow.currentTask ? '#e7f1ff' : '#fff',
              border: '1px solid #e0e0e0',
              borderRadius: index === 0 ? '8px 8px 0 0' : '0',
              borderBottom:
                index === tasks.length - 1 ? '1px solid #e0e0e0' : 'none',
              marginTop: index === 0 ? 0 : '-1px',
            }}
          >
            <div
              style={{
                width: '24px',
                height: '24px',
                borderRadius: '50%',
                backgroundColor: getTaskStatusColor(task.status),
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '12px',
                fontWeight: 'bold',
                marginRight: '12px',
              }}
            >
              {index + 1}
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 'bold' }}>{task.type}</div>
              <div style={{ fontSize: '12px', color: '#666' }}>
                Agent: {task.agent}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <span
                style={{
                  backgroundColor: getTaskStatusColor(task.status),
                  color: '#fff',
                  padding: '2px 8px',
                  borderRadius: '4px',
                  fontSize: '12px',
                }}
              >
                {task.status}
              </span>
              {task.durationMs && (
                <div style={{ fontSize: '12px', color: '#666', marginTop: '4px' }}>
                  {(task.durationMs / 1000).toFixed(1)}s
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Resume Dialog */}
      <ResumeWorkflowDialog
        workflow={workflow}
        isOpen={showResumeDialog}
        onClose={() => setShowResumeDialog(false)}
        onResume={handleResume}
      />
    </main>
  );
}
