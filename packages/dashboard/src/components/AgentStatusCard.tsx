/**
 * AgentStatusCard Component
 *
 * T133: Displays status of a single agent.
 */

'use client';

import type { Agent } from '@devops/core';

interface AgentStatusCardProps {
  agent: Agent;
  onClick?: () => void;
}

const STATUS_COLORS: Record<string, string> = {
  idle: '#28a745',
  busy: '#007bff',
  offline: '#6c757d',
  error: '#dc3545',
};

const AGENT_ICONS: Record<string, string> = {
  orchestrator: '🎯',
  builder: '🔨',
  deployer: '🚀',
  validator: '✅',
  monitor: '📊',
  auditor: '📋',
  notifier: '📢',
};

export function AgentStatusCard({ agent, onClick }: AgentStatusCardProps) {
  const statusColor = STATUS_COLORS[agent.status] || '#6c757d';
  const icon = AGENT_ICONS[agent.type] || '⚙️';

  const formatLastHeartbeat = (isoString: string) => {
    const date = new Date(isoString);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();

    if (diffMs < 60000) {
      const seconds = Math.floor(diffMs / 1000);
      return `${seconds}s ago`;
    }
    if (diffMs < 3600000) {
      const minutes = Math.floor(diffMs / 60000);
      return `${minutes}m ago`;
    }
    return date.toLocaleTimeString();
  };

  const isHealthy = agent.status === 'idle' || agent.status === 'busy';

  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      style={{
        border: '1px solid #e0e0e0',
        borderRadius: '8px',
        padding: '16px',
        backgroundColor: '#fff',
        cursor: onClick ? 'pointer' : 'default',
        transition: 'box-shadow 0.2s',
        position: 'relative',
        overflow: 'hidden',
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
      {/* Status indicator bar */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '4px',
          backgroundColor: statusColor,
        }}
      />

      {/* Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          marginBottom: '12px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '24px' }}>{icon}</span>
          <div>
            <div style={{ fontWeight: 'bold', fontSize: '16px', textTransform: 'capitalize' }}>
              {agent.type}
            </div>
            <div style={{ fontSize: '12px', color: '#666' }}>v{agent.version}</div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: statusColor,
            color: '#fff',
            padding: '4px 8px',
            borderRadius: '4px',
            fontSize: '11px',
            fontWeight: 'bold',
            textTransform: 'uppercase',
          }}
        >
          {isHealthy && (
            <span
              style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                backgroundColor: '#fff',
                animation: agent.status === 'busy' ? 'pulse 1.5s infinite' : 'none',
              }}
            />
          )}
          {agent.status}
        </div>
      </div>

      {/* Details */}
      <div style={{ fontSize: '13px' }}>
        {/* Heartbeat */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginBottom: '8px',
            color: '#666',
          }}
        >
          <span>Last heartbeat</span>
          <span style={{ fontWeight: 500 }}>{formatLastHeartbeat(agent.lastHeartbeat)}</span>
        </div>

        {/* Current task */}
        {agent.currentTaskId && (
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginBottom: '8px',
            }}
          >
            <span style={{ color: '#666' }}>Current task</span>
            <span
              style={{
                fontFamily: 'monospace',
                fontSize: '11px',
                backgroundColor: '#e9ecef',
                padding: '2px 6px',
                borderRadius: '4px',
              }}
            >
              {agent.currentTaskId.slice(0, 8)}...
            </span>
          </div>
        )}

        {/* Capabilities */}
        <div style={{ marginTop: '12px' }}>
          <div style={{ fontSize: '12px', color: '#666', marginBottom: '4px' }}>Capabilities</div>
          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
            {agent.capabilities.map((cap) => (
              <span
                key={cap}
                style={{
                  backgroundColor: '#e9ecef',
                  padding: '2px 6px',
                  borderRadius: '4px',
                  fontSize: '11px',
                }}
              >
                {cap}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Agent ID (on hover) */}
      <div
        style={{
          marginTop: '12px',
          paddingTop: '8px',
          borderTop: '1px solid #e9ecef',
          fontSize: '11px',
          color: '#adb5bd',
          fontFamily: 'monospace',
        }}
      >
        {agent.id}
      </div>

      {/* Pulse animation */}
      <style jsx>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
      `}</style>
    </div>
  );
}
