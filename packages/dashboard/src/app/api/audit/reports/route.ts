/**
 * Compliance Report API Route
 *
 * T087: POST /api/audit/reports - Generate compliance report
 */

import { NextRequest } from 'next/server';
import {
  jsonResponse,
  badRequest,
  serverError,
  parseBody,
} from '@/lib/api-utils';

/** Compliance report request body */
interface ComplianceReportRequest {
  startDate: string;
  endDate: string;
  environment?: 'sandbox' | 'staging' | 'production';
}

/** Report summary */
interface ReportSummary {
  totalWorkflows: number;
  completedWorkflows: number;
  failedWorkflows: number;
  totalApprovals: number;
  averageApprovalTime: number;
}

/** Violation entry */
interface Violation {
  type: string;
  workflowId: string;
  description: string;
  timestamp: string;
}

/** Compliance report response */
interface ComplianceReport {
  generatedAt: string;
  period: {
    startDate: string;
    endDate: string;
  };
  summary: ReportSummary;
  violations?: Violation[];
}

// Date format validation (YYYY-MM-DD)
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Valid environments
const VALID_ENVIRONMENTS = ['sandbox', 'staging', 'production'];

/**
 * POST /api/audit/reports
 * Generate a compliance report for the specified period.
 */
export async function POST(request: NextRequest) {
  try {
    // Parse request body
    const body = await parseBody<ComplianceReportRequest>(request);
    if (!body) {
      return badRequest('Invalid JSON body');
    }

    const { startDate, endDate, environment } = body;

    // Validate required fields
    if (!startDate || typeof startDate !== 'string') {
      return badRequest('startDate is required');
    }
    if (!endDate || typeof endDate !== 'string') {
      return badRequest('endDate is required');
    }

    // Validate date formats
    if (!DATE_REGEX.test(startDate)) {
      return badRequest('startDate must be in YYYY-MM-DD format');
    }
    if (!DATE_REGEX.test(endDate)) {
      return badRequest('endDate must be in YYYY-MM-DD format');
    }

    // Validate date range
    const start = new Date(startDate);
    const end = new Date(endDate);
    if (start > end) {
      return badRequest('startDate must be before or equal to endDate');
    }

    // Validate environment if provided
    if (environment && !VALID_ENVIRONMENTS.includes(environment)) {
      return badRequest(`environment must be one of: ${VALID_ENVIRONMENTS.join(', ')}`);
    }

    // In a real implementation, we would:
    // 1. Get the AuditorAgent
    // 2. Get state from StateManager
    // 3. Generate the compliance report

    try {
      // Dynamic import to avoid bundling issues
      const { getAuditorAgent } = await import('@devops/auditor');
      const { getStateManager } = await import('@devops/core');

      const auditor = getAuditorAgent();
      const stateManager = getStateManager();
      const state = await stateManager.readState();

      const report = await auditor.generateComplianceReport(
        { startDate, endDate, environment },
        state
      );

      return jsonResponse(report);
    } catch (importError) {
      // Fallback: Return mock report if agents not available
      console.warn('Agents not available, returning mock report');

      const mockReport: ComplianceReport = {
        generatedAt: new Date().toISOString(),
        period: {
          startDate,
          endDate,
        },
        summary: {
          totalWorkflows: 0,
          completedWorkflows: 0,
          failedWorkflows: 0,
          totalApprovals: 0,
          averageApprovalTime: 0,
        },
      };

      return jsonResponse(mockReport);
    }
  } catch (error) {
    console.error('Failed to generate compliance report:', error);
    return serverError('Failed to generate compliance report');
  }
}

/**
 * GET /api/audit/reports
 * List previously generated compliance reports.
 */
export async function GET() {
  try {
    // In a real implementation, we would:
    // 1. Query stored reports from database or file system
    // 2. Return paginated list

    // For now, return empty list
    return jsonResponse({
      reports: [],
      total: 0,
    });
  } catch (error) {
    console.error('Failed to list compliance reports:', error);
    return serverError('Failed to list compliance reports');
  }
}
