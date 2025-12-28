/**
 * Workflow Start API Route
 *
 * T046: POST /api/workflows/[workflowId]/start - Start a pending workflow
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import { jsonResponse, notFound, badRequest, serverError } from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ workflowId: string }>;
}

/**
 * POST /api/workflows/[workflowId]/start
 * Start a pending workflow.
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

    // Start workflow
    const result = await orchestrator.startWorkflow(workflowId);
    if (!result.success) {
      return badRequest(result.error ?? 'Failed to start workflow');
    }

    // Return updated workflow
    const updatedWorkflow = orchestrator.getWorkflow(workflowId);
    return jsonResponse(updatedWorkflow);
  } catch (error) {
    console.error('Failed to start workflow:', error);
    return serverError('Failed to start workflow');
  }
}
