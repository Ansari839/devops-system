/**
 * Workflow Pause API Route
 *
 * T047: POST /api/workflows/[workflowId]/pause - Pause a running workflow
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import { jsonResponse, notFound, badRequest, serverError } from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ workflowId: string }>;
}

/**
 * POST /api/workflows/[workflowId]/pause
 * Pause a running workflow.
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

    // Pause workflow
    const result = await orchestrator.pauseWorkflow(workflowId);
    if (!result.success) {
      return badRequest(result.error ?? 'Failed to pause workflow');
    }

    // Return updated workflow
    const updatedWorkflow = orchestrator.getWorkflow(workflowId);
    return jsonResponse(updatedWorkflow);
  } catch (error) {
    console.error('Failed to pause workflow:', error);
    return serverError('Failed to pause workflow');
  }
}
