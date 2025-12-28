/**
 * Workflow Resume API Route
 *
 * POST /api/workflows/[workflowId]/resume - Resume a paused workflow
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
  params: Promise<{ workflowId: string }>;
}

interface ResumeRequest {
  comments?: string;
}

/**
 * POST /api/workflows/[workflowId]/resume
 * Resume a paused workflow.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { workflowId } = await params;
    const orchestrator = await getOrchestrator();
    const userId = getUserId(request);

    // Check workflow exists
    const workflow = orchestrator.getWorkflow(workflowId);
    if (!workflow) {
      return notFound(`Workflow not found: ${workflowId}`);
    }

    // Parse optional body
    const body = await parseBody<ResumeRequest>(request);

    // Resume workflow
    const result = await orchestrator.resumeWorkflow(workflowId, userId);
    if (!result.success) {
      return badRequest(result.error ?? 'Failed to resume workflow');
    }

    // Return updated workflow
    const updatedWorkflow = orchestrator.getWorkflow(workflowId);
    return jsonResponse(updatedWorkflow);
  } catch (error) {
    console.error('Failed to resume workflow:', error);
    return serverError('Failed to resume workflow');
  }
}
