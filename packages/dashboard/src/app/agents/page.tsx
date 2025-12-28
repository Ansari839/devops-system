/**
 * Agents Status Page
 *
 * T136: Displays all registered agents with their status.
 */

'use client';

import { useState, useEffect, useCallback } from 'react';
import type { Agent } from '@devops/core';
import { AgentStatusGrid } from '@/components/AgentStatusGrid';

interface AgentsResponse {
  agents: Agent[];
  stats: {
    total: number;
    idle: number;
    busy: number;
    offline: number;
    error: number;
  };
}

export default function AgentsPage() {
  const [agents, setAgents] = useState<Agent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAgents = useCallback(async () => {
    try {
      const response = await fetch('/api/agents');
      if (!response.ok) {
        throw new Error('Failed to load agents');
      }
      const data: AgentsResponse = await response.json();
      setAgents(data.agents);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load agents');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAgents();

    // Poll for updates every 5 seconds
    const interval = setInterval(fetchAgents, 5000);
    return () => clearInterval(interval);
  }, [fetchAgents]);

  const handleRefresh = () => {
    setLoading(true);
    fetchAgents();
  };

  if (loading && agents.length === 0) {
    return (
      <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px' }}>
        <h1>Agent Status</h1>
        <p>Loading agents...</p>
      </main>
    );
  }

  return (
    <main style={{ maxWidth: '1200px', margin: '0 auto', padding: '20px' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '24px',
        }}
      >
        <div>
          <h1 style={{ margin: 0 }}>Agent Status</h1>
          <p style={{ color: '#666', margin: '4px 0 0 0' }}>
            Monitor the health and status of all registered agents
          </p>
        </div>
      </div>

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

      <AgentStatusGrid
        agents={agents}
        loading={loading}
        onRefresh={handleRefresh}
      />
    </main>
  );
}
