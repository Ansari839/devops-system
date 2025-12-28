/**
 * Workflow Tasks API Route
 *
 * GET /api/workflows/[workflowId]/tasks - List tasks for a workflow
 */

import { NextRequest } from 'next/server';
import { getOrchestrator } from '@/lib/orchestrator';
import { jsonResponse, notFound, serverError } from '@/lib/api-utils';

interface RouteParams {
  params: Promise<{ workflowId: string }>;
}

/**
 * GET /api/workflows/[workflowId]/tasks
 * Get all tasks for a workflow.
 */
export async function GET(request: NextRequest, { params }: RouteParams) {
  try {
    const { workflowId } = await params;
    const orchestrator = await getOrchestrator();

    // Check workflow exists
    const workflow = orchestrator.getWorkflow(workflowId);
    if (!workflow) {
      return notFound(`Workflow not found: ${workflowId}`);
    }

    // Get tasks
    const tasks = orchestrator.getWorkflowTasks(workflowId);
    return jsonResponse(tasks);
  } catch (error) {
    console.error('Failed to get workflow tasks:', error);
    return serverError('Failed to get workflow tasks');
  }
}
