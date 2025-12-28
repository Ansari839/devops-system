/**
 * Agents API Routes
 *
 * T135: GET /api/agents - List all registered agents with their status
 */

import { NextRequest } from 'next/server';
import type { AgentStatus, AgentType } from '@devops/core';
import { getOrchestrator } from '@/lib/orchestrator';
import {
  jsonResponse,
  serverError,
} from '@/lib/api-utils';

/**
 * GET /api/agents
 * List all registered agents with their current status.
 */
export async function GET(request: NextRequest) {
  try {
    const orchestrator = await getOrchestrator();
    const searchParams = request.nextUrl.searchParams;

    // Parse query parameters
    const status = searchParams.get('status') as AgentStatus | null;
    const type = searchParams.get('type') as AgentType | null;

    // Get all agents
    let agents = orchestrator.getAllAgents();

    // Apply filters
    if (status) {
      agents = agents.filter((a) => a.status === status);
    }
    if (type) {
      agents = agents.filter((a) => a.type === type);
    }

    // Sort by type (core agents first, then optional)
    const typeOrder: Record<AgentType, number> = {
      orchestrator: 0,
      validator: 1,
      auditor: 2,
      builder: 3,
      deployer: 4,
      monitor: 5,
      notifier: 6,
    };

    agents.sort((a, b) => {
      return (typeOrder[a.type] ?? 99) - (typeOrder[b.type] ?? 99);
    });

    // Calculate summary stats
    const stats = {
      total: agents.length,
      idle: agents.filter((a) => a.status === 'idle').length,
      busy: agents.filter((a) => a.status === 'busy').length,
      offline: agents.filter((a) => a.status === 'offline').length,
      error: agents.filter((a) => a.status === 'error').length,
    };

    return jsonResponse({
      agents,
      stats,
    });
  } catch (error) {
    console.error('Failed to list agents:', error);
    return serverError('Failed to list agents');
  }
}
