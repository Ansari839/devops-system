/**
 * Workflow API Routes
 *
 * T043: GET /api/workflows - List all workflows
 * T044: POST /api/workflows - Create a new workflow
 */

import { NextRequest } from 'next/server';
import type { CreateWorkflowRequest, WorkflowStatus, Environment } from '@devops/core';
import { getOrchestrator } from '@/lib/orchestrator';
import {
  jsonResponse,
  badRequest,
  serverError,
  getUserId,
  parseBody,
} from '@/lib/api-utils';

/**
 * GET /api/workflows
 * List all workflows with optional filtering.
 */
export async function GET(request: NextRequest) {
  try {
    const orchestrator = await getOrchestrator();
    const searchParams = request.nextUrl.searchParams;

    // Parse query parameters
    const status = searchParams.get('status') as WorkflowStatus | null;
    const environment = searchParams.get('environment') as Environment | null;
    const limit = parseInt(searchParams.get('limit') ?? '50', 10);
    const offset = parseInt(searchParams.get('offset') ?? '0', 10);

    // Get all workflows
    let workflows = orchestrator.getAllWorkflows();

    // Apply filters
    if (status) {
      workflows = workflows.filter((w) => w.status === status);
    }
    if (environment) {
      workflows = workflows.filter((w) => w.environment === environment);
    }

    // Sort by startedAt descending (newest first)
    workflows.sort((a, b) => {
      return new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime();
    });

    // Paginate
    const total = workflows.length;
    const paginated = workflows.slice(offset, offset + limit);

    return jsonResponse({
      workflows: paginated,
      total,
      limit,
      offset,
    });
  } catch (error) {
    console.error('Failed to list workflows:', error);
    return serverError('Failed to list workflows');
  }
}

/**
 * POST /api/workflows
 * Create a new workflow.
 */
export async function POST(request: NextRequest) {
  try {
    const orchestrator = await getOrchestrator();
    const userId = getUserId(request);

    // Parse request body
    const body = await parseBody<CreateWorkflowRequest>(request);
    if (!body) {
      return badRequest('Invalid JSON body');
    }

    // Validate required fields
    if (!body.name || typeof body.name !== 'string') {
      return badRequest('Workflow name is required');
    }
    if (!body.environment) {
      return badRequest('Environment is required');
    }
    if (!body.tasks || !Array.isArray(body.tasks) || body.tasks.length === 0) {
      return badRequest('At least one task is required');
    }

    // Create workflow
    const result = orchestrator.createWorkflow(body, userId);

    if (!result.success) {
      return badRequest(result.error ?? 'Failed to create workflow');
    }

    return jsonResponse(result.workflow, 201);
  } catch (error) {
    console.error('Failed to create workflow:', error);
    return serverError('Failed to create workflow');
  }
}
