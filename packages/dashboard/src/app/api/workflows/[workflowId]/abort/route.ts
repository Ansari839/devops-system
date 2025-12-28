/**
 * Workflow Abort API Route
 *
 * POST /api/workflows/[workflowId]/abort - Abort a workflow
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import {
  jsonResponse,
  notFound,
  badRequest,
  serverError,
  parseBody,
} from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ workflowId: string }>;
}

interface AbortRequest {
  reason: string;
}

/**
 * POST /api/workflows/[workflowId]/abort
 * Abort a workflow.
 */
export async function POST(request: NextRequest, { params }: RouteParams) {
  try {
    const { workflowId } = await params;
    const orchestrator = await getOrchestrator();

    // Check workflow exists
    const workflow = orchestrator.getWorkflow(workflowId);
    if (!workflow) {
      return notFound(`Workflow not found: ${workflowId}`);
    }

    // Parse body
    const body = await parseBody<AbortRequest>(request);
    if (!body?.reason) {
      return badRequest('Abort reason is required');
    }

    // Abort workflow
    const result = await orchestrator.abortWorkflow(workflowId, body.reason);
    if (!result.success) {
      return badRequest(result.error ?? 'Failed to abort workflow');
    }

    // Return updated workflow
    const updatedWorkflow = orchestrator.getWorkflow(workflowId);
    return jsonResponse(updatedWorkflow);
  } catch (error) {
    console.error('Failed to abort workflow:', error);
    return serverError('Failed to abort workflow');
  }
}
