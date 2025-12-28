/**
 * Contract Test: POST /api/audit/reports
 *
 * T079: Validates compliance report API request/response against OpenAPI schema.
 */

import { describe, it, expect } from 'vitest';

/** Compliance Report Request */
interface ComplianceReportRequest {
  startDate: string;
  endDate: string;
  environment?: 'sandbox' | 'staging' | 'production';
}

/** Violation Entry */
interface Violation {
  type: string;
  workflowId: string;
  description: string;
  timestamp: string;
}

/** Compliance Report Response */
interface ComplianceReport {
  generatedAt: string;
  period: {
    startDate: string;
    endDate: string;
  };
  summary: {
    totalWorkflows: number;
    completedWorkflows: number;
    failedWorkflows: number;
    totalApprovals: number;
    averageApprovalTime: number;
  };
  violations?: Violation[];
}

/**
 * Validate compliance report request schema.
 */
function validateRequest(request: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (typeof request !== 'object' || request === null) {
    return { valid: false, errors: ['Request must be an object'] };
  }

  const r = request as Record<string, unknown>;

  // Required: startDate (YYYY-MM-DD)
  if (typeof r.startDate !== 'string') {
    errors.push('startDate is required and must be a string');
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(r.startDate)) {
    errors.push('startDate must be in YYYY-MM-DD format');
  }

  // Required: endDate (YYYY-MM-DD)
  if (typeof r.endDate !== 'string') {
    errors.push('endDate is required and must be a string');
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(r.endDate)) {
    errors.push('endDate must be in YYYY-MM-DD format');
  }

  // Validate date range
  if (typeof r.startDate === 'string' && typeof r.endDate === 'string') {
    const start = new Date(r.startDate);
    const end = new Date(r.endDate);
    if (start > end) {
      errors.push('startDate must be before or equal to endDate');
    }
  }

  // Optional: environment
  if (r.environment !== undefined) {
    const validEnvironments = ['sandbox', 'staging', 'production'];
    if (!validEnvironments.includes(r.environment as string)) {
      errors.push(`environment must be one of: ${validEnvironments.join(', ')}`);
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate compliance report response schema.
 */
function validateResponse(response: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (typeof response !== 'object' || response === null) {
    return { valid: false, errors: ['Response must be an object'] };
  }

  const r = response as Record<string, unknown>;

  // Required: generatedAt (ISO 8601)
  if (typeof r.generatedAt !== 'string') {
    errors.push('generatedAt is required and must be a string');
  } else if (isNaN(Date.parse(r.generatedAt))) {
    errors.push('generatedAt must be a valid ISO 8601 date-time');
  }

  // Required: period
  if (typeof r.period !== 'object' || r.period === null) {
    errors.push('period is required and must be an object');
  } else {
    const period = r.period as Record<string, unknown>;
    if (typeof period.startDate !== 'string') {
      errors.push('period.startDate is required');
    }
    if (typeof period.endDate !== 'string') {
      errors.push('period.endDate is required');
    }
  }

  // Required: summary
  if (typeof r.summary !== 'object' || r.summary === null) {
    errors.push('summary is required and must be an object');
  } else {
    const summary = r.summary as Record<string, unknown>;

    if (typeof summary.totalWorkflows !== 'number') {
      errors.push('summary.totalWorkflows must be a number');
    } else if (summary.totalWorkflows < 0) {
      errors.push('summary.totalWorkflows must be non-negative');
    }

    if (typeof summary.completedWorkflows !== 'number') {
      errors.push('summary.completedWorkflows must be a number');
    }

    if (typeof summary.failedWorkflows !== 'number') {
      errors.push('summary.failedWorkflows must be a number');
    }

    if (typeof summary.totalApprovals !== 'number') {
      errors.push('summary.totalApprovals must be a number');
    }

    if (typeof summary.averageApprovalTime !== 'number') {
      errors.push('summary.averageApprovalTime must be a number');
    }
  }

  // Optional: violations
  if (r.violations !== undefined) {
    if (!Array.isArray(r.violations)) {
      errors.push('violations must be an array if provided');
    } else {
      (r.violations as unknown[]).forEach((violation, index) => {
        const violationErrors = validateViolation(violation, index);
        errors.push(...violationErrors);
      });
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a single violation entry.
 */
function validateViolation(violation: unknown, index: number): string[] {
  const errors: string[] = [];
  const prefix = `violations[${index}]`;

  if (typeof violation !== 'object' || violation === null) {
    return [`${prefix} must be an object`];
  }

  const v = violation as Record<string, unknown>;

  if (typeof v.type !== 'string') {
    errors.push(`${prefix}.type must be a string`);
  }

  if (typeof v.workflowId !== 'string') {
    errors.push(`${prefix}.workflowId must be a string`);
  }

  if (typeof v.description !== 'string') {
    errors.push(`${prefix}.description must be a string`);
  }

  if (typeof v.timestamp !== 'string') {
    errors.push(`${prefix}.timestamp must be a string`);
  } else if (isNaN(Date.parse(v.timestamp))) {
    errors.push(`${prefix}.timestamp must be a valid ISO 8601 date-time`);
  }

  return errors;
}

describe('Compliance Report Contract Tests (T079)', () => {
  describe('Request Schema', () => {
    it('should accept valid request with required fields', () => {
      const request: ComplianceReportRequest = {
        startDate: '2025-12-01',
        endDate: '2025-12-31',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept valid request with optional environment', () => {
      const request: ComplianceReportRequest = {
        startDate: '2025-12-01',
        endDate: '2025-12-31',
        environment: 'production',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(true);
    });

    it('should reject request without startDate', () => {
      const request = {
        endDate: '2025-12-31',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('startDate is required and must be a string');
    });

    it('should reject request without endDate', () => {
      const request = {
        startDate: '2025-12-01',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('endDate is required and must be a string');
    });

    it('should reject request with invalid date format', () => {
      const request = {
        startDate: '2025/12/01',
        endDate: '2025-12-31',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('startDate must be in YYYY-MM-DD format');
    });

    it('should reject request with startDate after endDate', () => {
      const request = {
        startDate: '2025-12-31',
        endDate: '2025-12-01',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('startDate must be before or equal to endDate');
    });

    it('should reject request with invalid environment', () => {
      const request = {
        startDate: '2025-12-01',
        endDate: '2025-12-31',
        environment: 'invalid',
      };

      const result = validateRequest(request);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('environment must be one of'))).toBe(true);
    });

    ['sandbox', 'staging', 'production'].forEach((env) => {
      it(`should accept environment: ${env}`, () => {
        const request = {
          startDate: '2025-12-01',
          endDate: '2025-12-31',
          environment: env,
        };

        const result = validateRequest(request);
        expect(result.valid).toBe(true);
      });
    });
  });

  describe('Response Schema', () => {
    it('should accept valid response with required fields', () => {
      const response: ComplianceReport = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: {
          startDate: '2025-12-01',
          endDate: '2025-12-31',
        },
        summary: {
          totalWorkflows: 150,
          completedWorkflows: 140,
          failedWorkflows: 10,
          totalApprovals: 75,
          averageApprovalTime: 3600000,
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept response with violations', () => {
      const response: ComplianceReport = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: {
          startDate: '2025-12-01',
          endDate: '2025-12-31',
        },
        summary: {
          totalWorkflows: 150,
          completedWorkflows: 140,
          failedWorkflows: 10,
          totalApprovals: 75,
          averageApprovalTime: 3600000,
        },
        violations: [
          {
            type: 'approval_timeout',
            workflowId: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d',
            description: 'Approval timeout exceeded 24 hours',
            timestamp: '2025-12-15T10:00:00.000Z',
          },
          {
            type: 'unauthorized_resume',
            workflowId: 'b2c3d4e5-f6a7-4b8c-9d0e-1f2a3b4c5d6e',
            description: 'Workflow resumed without proper authorization',
            timestamp: '2025-12-20T14:30:00.000Z',
          },
        ],
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(true);
    });

    it('should reject response without generatedAt', () => {
      const response = {
        period: { startDate: '2025-12-01', endDate: '2025-12-31' },
        summary: {
          totalWorkflows: 150,
          completedWorkflows: 140,
          failedWorkflows: 10,
          totalApprovals: 75,
          averageApprovalTime: 3600000,
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('generatedAt is required and must be a string');
    });

    it('should reject response with invalid generatedAt format', () => {
      const response = {
        generatedAt: 'not-a-date',
        period: { startDate: '2025-12-01', endDate: '2025-12-31' },
        summary: {
          totalWorkflows: 150,
          completedWorkflows: 140,
          failedWorkflows: 10,
          totalApprovals: 75,
          averageApprovalTime: 3600000,
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('generatedAt must be a valid ISO 8601 date-time');
    });

    it('should reject response without period', () => {
      const response = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        summary: {
          totalWorkflows: 150,
          completedWorkflows: 140,
          failedWorkflows: 10,
          totalApprovals: 75,
          averageApprovalTime: 3600000,
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('period is required and must be an object');
    });

    it('should reject response without summary', () => {
      const response = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: { startDate: '2025-12-01', endDate: '2025-12-31' },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('summary is required and must be an object');
    });

    it('should reject response with negative totalWorkflows', () => {
      const response = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: { startDate: '2025-12-01', endDate: '2025-12-31' },
        summary: {
          totalWorkflows: -1,
          completedWorkflows: 0,
          failedWorkflows: 0,
          totalApprovals: 0,
          averageApprovalTime: 0,
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('summary.totalWorkflows must be non-negative');
    });

    it('should reject violations with missing fields', () => {
      const response = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: { startDate: '2025-12-01', endDate: '2025-12-31' },
        summary: {
          totalWorkflows: 150,
          completedWorkflows: 140,
          failedWorkflows: 10,
          totalApprovals: 75,
          averageApprovalTime: 3600000,
        },
        violations: [
          {
            type: 'approval_timeout',
            // Missing workflowId, description, timestamp
          },
        ],
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('violations[0].workflowId must be a string');
      expect(result.errors).toContain('violations[0].description must be a string');
      expect(result.errors).toContain('violations[0].timestamp must be a string');
    });
  });

  describe('Summary Calculations', () => {
    it('should allow completed + failed <= total', () => {
      const response: ComplianceReport = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: { startDate: '2025-12-01', endDate: '2025-12-31' },
        summary: {
          totalWorkflows: 100,
          completedWorkflows: 80,
          failedWorkflows: 20,
          totalApprovals: 50,
          averageApprovalTime: 1800000, // 30 minutes
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(true);

      // Verify logical consistency
      const { summary } = response;
      expect(summary.completedWorkflows + summary.failedWorkflows).toBeLessThanOrEqual(
        summary.totalWorkflows
      );
    });

    it('should allow zero values for empty periods', () => {
      const response: ComplianceReport = {
        generatedAt: '2025-12-25T15:00:00.000Z',
        period: { startDate: '2025-12-25', endDate: '2025-12-25' },
        summary: {
          totalWorkflows: 0,
          completedWorkflows: 0,
          failedWorkflows: 0,
          totalApprovals: 0,
          averageApprovalTime: 0,
        },
      };

      const result = validateResponse(response);
      expect(result.valid).toBe(true);
    });
  });
});
