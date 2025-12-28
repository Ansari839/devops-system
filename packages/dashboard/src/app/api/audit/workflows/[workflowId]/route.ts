/**
 * Audit Trail API Route
 *
 * T086: GET /api/audit/workflows/{workflowId} - Get audit trail for a workflow
 */

import { NextRequest } from 'next/server';
import {
  jsonResponse,
  notFound,
  badRequest,
  serverError,
} from '@/lib/api-utils';

// Types for audit trail
interface AuditEvent {
  timestamp: string;
  type: string;
  actor: string;
  details?: Record<string, unknown>;
}

interface AuditTrail {
  workflowId: string;
  events: AuditEvent[];
}

// UUID v4 validation regex
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * GET /api/audit/workflows/[workflowId]
 * Get the complete audit trail for a workflow.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ workflowId: string }> }
) {
  try {
    const { workflowId } = await params;

    // Validate workflowId format
    if (!UUID_REGEX.test(workflowId)) {
      return badRequest('Invalid workflow ID format. Must be a valid UUID v4.');
    }

    // In a real implementation, we would:
    // 1. Get the AuditorAgent
    // 2. Aggregate logs for the workflow
    // 3. Build the audit trail

    // For now, we'll return a mock trail or use the auditor agent when available
    try {
      // Dynamic import to avoid bundling issues in Next.js
      const { getAuditorAgent } = await import('@devops/auditor');
      const auditor = getAuditorAgent();

      // Get audit trail
      const trail = await auditor.getAuditTrail(workflowId);

      return jsonResponse(trail);
    } catch (importError) {
      // Fallback: Return mock data if agent not available
      console.warn('Auditor agent not available, returning mock trail');

      const mockTrail: AuditTrail = {
        workflowId,
        events: [
          {
            timestamp: new Date().toISOString(),
            type: 'workflow_created',
            actor: 'system',
            details: { note: 'Mock audit trail - auditor agent not initialized' },
          },
        ],
      };

      return jsonResponse(mockTrail);
    }
  } catch (error) {
    console.error('Failed to get audit trail:', error);

    if (error instanceof Error && error.message.includes('not found')) {
      return notFound(`Workflow ${(await params).workflowId} not found`);
    }

    return serverError('Failed to retrieve audit trail');
  }
}
