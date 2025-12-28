/**
 * WorkflowList Component
 *
 * T127: Displays a list of workflows with filtering and sorting.
 */

'use client';

import { useState, useMemo } from 'react';
import type { Workflow } from '@devops/core';
import { WorkflowCard } from './WorkflowCard';

interface WorkflowListProps {
  workflows: Workflow[];
  onWorkflowClick?: (workflow: Workflow) => void;
  onRefresh?: () => void;
  loading?: boolean;
}

type SortField = 'name' | 'status' | 'startedAt' | 'environment';
type SortDirection = 'asc' | 'desc';
type StatusFilter = 'all' | 'pending' | 'running' | 'paused' | 'completed' | 'failed' | 'aborted';

export function WorkflowList({
  workflows,
  onWorkflowClick,
  onRefresh,
  loading,
}: WorkflowListProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [environmentFilter, setEnvironmentFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('startedAt');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [searchTerm, setSearchTerm] = useState('');

  // Get unique environments
  const environments = useMemo(() => {
    const envSet = new Set(workflows.map(w => w.environment));
    return Array.from(envSet).sort();
  }, [workflows]);

  // Filter and sort workflows
  const filteredWorkflows = useMemo(() => {
    let result = [...workflows];

    // Apply status filter
    if (statusFilter !== 'all') {
      result = result.filter(w => w.status === statusFilter);
    }

    // Apply environment filter
    if (environmentFilter !== 'all') {
      result = result.filter(w => w.environment === environmentFilter);
    }

    // Apply search filter
    if (searchTerm) {
      const search = searchTerm.toLowerCase();
      result = result.filter(
        w =>
          w.name.toLowerCase().includes(search) ||
          w.id.toLowerCase().includes(search) ||
          w.branch.toLowerCase().includes(search)
      );
    }

    // Sort
    result.sort((a, b) => {
      let comparison = 0;

      switch (sortField) {
        case 'name':
          comparison = a.name.localeCompare(b.name);
          break;
        case 'status':
          comparison = a.status.localeCompare(b.status);
          break;
        case 'environment':
          comparison = a.environment.localeCompare(b.environment);
          break;
        case 'startedAt':
        default:
          comparison = new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime();
          break;
      }

      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [workflows, statusFilter, environmentFilter, searchTerm, sortField, sortDirection]);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const w of workflows) {
      counts[w.status] = (counts[w.status] || 0) + 1;
    }
    return counts;
  }, [workflows]);

  return (
    <div>
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          gap: '12px',
          marginBottom: '16px',
          flexWrap: 'wrap',
          alignItems: 'center',
        }}
      >
        {/* Search */}
        <input
          type="text"
          placeholder="Search workflows..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{
            padding: '8px 12px',
            border: '1px solid #ccc',
            borderRadius: '4px',
            flex: '1',
            minWidth: '200px',
          }}
        />

        {/* Status Filter */}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          style={{
            padding: '8px 12px',
            border: '1px solid #ccc',
            borderRadius: '4px',
          }}
        >
          <option value="all">All Statuses ({workflows.length})</option>
          <option value="pending">Pending ({statusCounts.pending || 0})</option>
          <option value="running">Running ({statusCounts.running || 0})</option>
          <option value="paused">Paused ({statusCounts.paused || 0})</option>
          <option value="completed">Completed ({statusCounts.completed || 0})</option>
          <option value="failed">Failed ({statusCounts.failed || 0})</option>
          <option value="aborted">Aborted ({statusCounts.aborted || 0})</option>
        </select>

        {/* Environment Filter */}
        <select
          value={environmentFilter}
          onChange={(e) => setEnvironmentFilter(e.target.value)}
          style={{
            padding: '8px 12px',
            border: '1px solid #ccc',
            borderRadius: '4px',
          }}
        >
          <option value="all">All Environments</option>
          {environments.map((env) => (
            <option key={env} value={env}>
              {env}
            </option>
          ))}
        </select>

        {/* Sort */}
        <select
          value={`${sortField}-${sortDirection}`}
          onChange={(e) => {
            const [field, direction] = e.target.value.split('-') as [SortField, SortDirection];
            setSortField(field);
            setSortDirection(direction);
          }}
          style={{
            padding: '8px 12px',
            border: '1px solid #ccc',
            borderRadius: '4px',
          }}
        >
          <option value="startedAt-desc">Newest First</option>
          <option value="startedAt-asc">Oldest First</option>
          <option value="name-asc">Name A-Z</option>
          <option value="name-desc">Name Z-A</option>
          <option value="status-asc">Status A-Z</option>
          <option value="status-desc">Status Z-A</option>
        </select>

        {/* Refresh Button */}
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

      {/* Status Summary */}
      <div
        style={{
          display: 'flex',
          gap: '16px',
          marginBottom: '16px',
          padding: '12px',
          backgroundColor: '#f8f9fa',
          borderRadius: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span style={{ fontWeight: 'bold' }}>
          {filteredWorkflows.length} workflow{filteredWorkflows.length !== 1 ? 's' : ''}
        </span>
        {statusCounts.running > 0 && (
          <span style={{ color: '#007bff' }}>
            {statusCounts.running} running
          </span>
        )}
        {statusCounts.paused > 0 && (
          <span style={{ color: '#ffc107' }}>
            {statusCounts.paused} paused
          </span>
        )}
        {statusCounts.failed > 0 && (
          <span style={{ color: '#dc3545' }}>
            {statusCounts.failed} failed
          </span>
        )}
      </div>

      {/* Workflow Cards */}
      {filteredWorkflows.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '40px',
            backgroundColor: '#f8f9fa',
            borderRadius: '8px',
          }}
        >
          <div style={{ fontSize: '24px', marginBottom: '8px' }}>No workflows found</div>
          <div style={{ color: '#666' }}>
            {workflows.length === 0
              ? 'Create a workflow to get started.'
              : 'Try adjusting your filters.'}
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {filteredWorkflows.map((workflow) => (
            <WorkflowCard
              key={workflow.id}
              workflow={workflow}
              onClick={onWorkflowClick ? () => onWorkflowClick(workflow) : undefined}
            />
          ))}
        </div>
      )}
    </div>
  );
}
