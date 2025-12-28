/**
 * Single Workflow API Routes
 *
 * T045: GET /api/workflows/[workflowId] - Get workflow by ID
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import { jsonResponse, notFound, serverError } from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ workflowId: string }>;
}

/**
 * GET /api/workflows/[workflowId]
 * Get a single workflow by ID.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { workflowId } = await params;
    const orchestrator = await getOrchestrator();

    const workflow = orchestrator.getWorkflow(workflowId);
    if (!workflow) {
      return notFound(`Workflow not found: ${workflowId}`);
    }

    return jsonResponse(workflow);
  } catch (error) {
    console.error('Failed to get workflow:', error);
    return serverError('Failed to get workflow');
  }
}
