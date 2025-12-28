/**
 * useWorkflowStatus Hook
 *
 * T050: React hook for subscribing to workflow status updates via SSE.
 */

'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import type { Workflow, WorkflowStatus } from '@devops/core';

/** Hook options */
export interface UseWorkflowStatusOptions {
  /** Specific workflow ID to watch (optional) */
  workflowId?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
  /** Reconnect delay in ms */
  reconnectDelayMs?: number;
}

/** Hook return value */
export interface UseWorkflowStatusResult {
  /** All workflows from latest state */
  workflows: Record<string, Workflow>;
  /** Specific workflow if workflowId was provided */
  workflow: Workflow | null;
  /** Connection status */
  connected: boolean;
  /** Last error */
  error: Error | null;
  /** Manually reconnect */
  reconnect: () => void;
}

/**
 * React hook for subscribing to workflow status updates.
 */
export function useWorkflowStatus(
  options: UseWorkflowStatusOptions = {}
): UseWorkflowStatusResult {
  const {
    workflowId,
    autoReconnect = true,
    reconnectDelayMs = 3000,
  } = options;

  const [workflows, setWorkflows] = useState<Record<string, Workflow>>({});
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const connect = useCallback(() => {
    // Close existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    // Clear any pending reconnect
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }

    try {
      const eventSource = new EventSource('/api/state/stream');
      eventSourceRef.current = eventSource;

      eventSource.onopen = () => {
        setConnected(true);
        setError(null);
      };

      eventSource.addEventListener('state', (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.state?.workflows) {
            setWorkflows(data.state.workflows);
          }
        } catch (e) {
          console.error('Failed to parse state event:', e);
        }
      });

      eventSource.addEventListener('workflow', (event) => {
        try {
          const data = JSON.parse(event.data);
          // Update the specific workflow status
          setWorkflows((prev) => {
            const workflow = prev[data.workflowId];
            if (workflow) {
              return {
                ...prev,
                [data.workflowId]: {
                  ...workflow,
                  status: data.newStatus as WorkflowStatus,
                },
              };
            }
            return prev;
          });
        } catch (e) {
          console.error('Failed to parse workflow event:', e);
        }
      });

      eventSource.addEventListener('error', (event) => {
        console.error('SSE error:', event);
      });

      eventSource.onerror = () => {
        setConnected(false);
        eventSource.close();
        eventSourceRef.current = null;

        // Auto-reconnect
        if (autoReconnect) {
          reconnectTimeoutRef.current = setTimeout(() => {
            connect();
          }, reconnectDelayMs);
        }
      };
    } catch (e) {
      setError(e instanceof Error ? e : new Error('Failed to connect'));
      setConnected(false);
    }
  }, [autoReconnect, reconnectDelayMs]);

  const reconnect = useCallback(() => {
    setError(null);
    connect();
  }, [connect]);

  // Connect on mount
  useEffect(() => {
    connect();

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
        reconnectTimeoutRef.current = null;
      }
    };
  }, [connect]);

  // Get specific workflow if ID provided
  const workflow = workflowId ? workflows[workflowId] ?? null : null;

  return {
    workflows,
    workflow,
    connected,
    error,
    reconnect,
  };
}
