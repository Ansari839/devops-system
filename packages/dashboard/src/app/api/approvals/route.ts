/**
 * Approvals API Route
 *
 * GET /api/approvals - List all approvals
 */

import { NextRequest } from 'next/server';
import type { ApprovalStatus } from '@devops/core';
import { getOrchestrator } from '@/lib/orchestrator';
import { jsonResponse, serverError } from '@/lib/api-utils';

/**
 * GET /api/approvals
 * List approvals with optional filtering.
 */
export async function GET(request: NextRequest) {
  try {
    const orchestrator = await getOrchestrator();
    const searchParams = request.nextUrl.searchParams;

    // Parse query parameters
    const status = searchParams.get('status') as ApprovalStatus | null;

    // Get pending approvals (the most common use case)
    let approvals = orchestrator.getPendingApprovals();

    // If a specific status is requested and it's not 'pending',
    // we'd need access to all approvals from the approval manager
    // For now, only pending approvals are returned via the orchestrator API

    return jsonResponse(approvals);
  } catch (error) {
    console.error('Failed to list approvals:', error);
    return serverError('Failed to list approvals');
  }
}
