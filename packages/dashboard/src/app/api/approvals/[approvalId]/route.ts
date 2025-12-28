/**
 * Single Approval API Route
 *
 * GET /api/approvals/[approvalId] - Get approval by ID
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import { jsonResponse, notFound, serverError } from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ approvalId: string }>;
}

/**
 * GET /api/approvals/[approvalId]
 * Get a single approval by ID.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { approvalId } = await params;
    const orchestrator = await getOrchestrator();

    const approval = orchestrator
      .getWorkflowManager()
      .getApprovalManager()
      .getApproval(approvalId);

    if (!approval) {
      return notFound(`Approval not found: ${approvalId}`);
    }

    return jsonResponse(approval);
  } catch (error) {
    console.error('Failed to get approval:', error);
    return serverError('Failed to get approval');
  }
}
