/**
 * AgentStatusGrid Component
 *
 * T134: Displays a grid of agent status cards with summary.
 */

'use client';

import { useMemo } from 'react';
import type { Agent } from '@devops/core';
import { AgentStatusCard } from './AgentStatusCard';

interface AgentStatusGridProps {
  agents: Agent[];
  onAgentClick?: (agent: Agent) => void;
  loading?: boolean;
  onRefresh?: () => void;
}

export function AgentStatusGrid({
  agents,
  onAgentClick,
  loading,
  onRefresh,
}: AgentStatusGridProps) {
  const stats = useMemo(() => {
    return {
      total: agents.length,
      idle: agents.filter(a => a.status === 'idle').length,
      busy: agents.filter(a => a.status === 'busy').length,
      offline: agents.filter(a => a.status === 'offline').length,
      error: agents.filter(a => a.status === 'error').length,
    };
  }, [agents]);

  const healthPercentage = useMemo(() => {
    if (agents.length === 0) return 100;
    const healthy = stats.idle + stats.busy;
    return Math.round((healthy / agents.length) * 100);
  }, [agents.length, stats.idle, stats.busy]);

  const sortedAgents = useMemo(() => {
    const order: Record<string, number> = {
      orchestrator: 0,
      builder: 1,
      deployer: 2,
      validator: 3,
      monitor: 4,
      auditor: 5,
      notifier: 6,
    };

    return [...agents].sort((a, b) => {
      const orderA = order[a.type] ?? 99;
      const orderB = order[b.type] ?? 99;
      return orderA - orderB;
    });
  }, [agents]);

  return (
    <div>
      {/* Summary bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '16px',
          backgroundColor: '#f8f9fa',
          borderRadius: '8px',
          marginBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', gap: '24px', flexWrap: 'wrap' }}>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 'bold' }}>{stats.total}</div>
            <div style={{ fontSize: '12px', color: '#666' }}>Total Agents</div>
          </div>

          <div style={{ display: 'flex', gap: '16px' }}>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: '20px',
                  fontWeight: 'bold',
                  color: '#28a745',
                }}
              >
                {stats.idle}
              </div>
              <div style={{ fontSize: '11px', color: '#666' }}>Idle</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: '20px',
                  fontWeight: 'bold',
                  color: '#007bff',
                }}
              >
                {stats.busy}
              </div>
              <div style={{ fontSize: '11px', color: '#666' }}>Busy</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div
                style={{
                  fontSize: '20px',
                  fontWeight: 'bold',
                  color: '#6c757d',
                }}
              >
                {stats.offline}
              </div>
              <div style={{ fontSize: '11px', color: '#666' }}>Offline</div>
            </div>
            {stats.error > 0 && (
              <div style={{ textAlign: 'center' }}>
                <div
                  style={{
                    fontSize: '20px',
                    fontWeight: 'bold',
                    color: '#dc3545',
                  }}
                >
                  {stats.error}
                </div>
                <div style={{ fontSize: '11px', color: '#666' }}>Error</div>
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {/* Health indicator */}
          <div style={{ textAlign: 'center' }}>
            <div
              style={{
                fontSize: '24px',
                fontWeight: 'bold',
                color: healthPercentage >= 80 ? '#28a745' : healthPercentage >= 50 ? '#ffc107' : '#dc3545',
              }}
            >
              {healthPercentage}%
            </div>
            <div style={{ fontSize: '11px', color: '#666' }}>Health</div>
          </div>

          {/* Refresh button */}
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={loading}
              style={{
                padding: '8px 16px',
                backgroundColor: '#fff',
                border: '1px solid #ccc',
                borderRadius: '4px',
                cursor: loading ? 'not-allowed' : 'pointer',
                opacity: loading ? 0.7 : 1,
              }}
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      {/* Agent grid */}
      {agents.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '40px',
            backgroundColor: '#f8f9fa',
            borderRadius: '8px',
          }}
        >
          <div style={{ fontSize: '24px', marginBottom: '8px' }}>No agents registered</div>
          <div style={{ color: '#666' }}>
            Start agents to see them here.
          </div>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '16px',
          }}
        >
          {sortedAgents.map((agent) => (
            <AgentStatusCard
              key={agent.id}
              agent={agent}
              onClick={onAgentClick ? () => onAgentClick(agent) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}
