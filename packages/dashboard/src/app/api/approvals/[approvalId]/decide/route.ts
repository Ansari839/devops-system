/**
 * Approval Decision API Route
 *
 * POST /api/approvals/[approvalId]/decide - Make approval decision
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import {
  jsonResponse,
  notFound,
  badRequest,
  serverError,
  getUserId,
  parseBody,
} from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ approvalId: string }>;
}

interface DecisionRequest {
  decision: 'approve' | 'reject';
  comments?: string;
}

/**
 * POST /api/approvals/[approvalId]/decide
 * Make an approval decision.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { approvalId } = await params;
    const orchestrator = await getOrchestrator();
    const userId = getUserId(request);

    // Get approval
    const approval = orchestrator
      .getWorkflowManager()
      .getApprovalManager()
      .getApproval(approvalId);

    if (!approval) {
      return notFound(`Approval not found: ${approvalId}`);
    }

    // Parse body
    const body = await parseBody<DecisionRequest>(request);
    if (!body?.decision || !['approve', 'reject'].includes(body.decision)) {
      return badRequest('Valid decision (approve or reject) is required');
    }

    // Check if already decided
    if (approval.status !== 'pending') {
      return badRequest(`Approval already ${approval.status}`);
    }

    // Process decision
    await orchestrator.processApprovalDecision(
      approvalId,
      body.decision,
      userId,
      body.comments
    );

    // Return updated approval
    const updatedApproval = orchestrator
      .getWorkflowManager()
      .getApprovalManager()
      .getApproval(approvalId);

    return jsonResponse(updatedApproval);
  } catch (error) {
    console.error('Failed to process approval decision:', error);
    return serverError('Failed to process approval decision');
  }
}
