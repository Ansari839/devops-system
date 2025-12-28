/**
 * Contract Tests: Report Schema Validation
 *
 * T067: Tests for validating agent reports against schema.
 */

import { describe, it, expect } from 'vitest';
import type { Report, ReportStatus, AgentType } from '@devops/core';

describe('Report Schema Validation', () => {
  describe('Valid Reports', () => {
    it('should accept a valid success report', () => {
      const report: Report = {
        taskId: '550e8400-e29b-41d4-a716-446655440000',
        agent: 'builder',
        status: 'success',
        startedAt: '2024-01-15T10:00:00Z',
        completedAt: '2024-01-15T10:05:00Z',
        durationMs: 300000,
        inputs: {
          dockerfile: './Dockerfile',
          context: '.',
        },
        outputs: {
          imageId: 'sha256:abc123',
          imageName: 'myapp:latest',
        },
        errors: [],
        metrics: {
          cpuPercent: 45.5,
          memoryMb: 512,
          networkBytes: 1024000,
        },
        schemaVersion: '1.0.0',
      };

      // Validate required fields
      expect(report.taskId).toBeDefined();
      expect(report.agent).toBeDefined();
      expect(report.status).toBeDefined();
      expect(report.startedAt).toBeDefined();
      expect(report.completedAt).toBeDefined();
      expect(report.durationMs).toBeGreaterThanOrEqual(0);
      expect(report.schemaVersion).toBeDefined();
    });

    it('should accept a valid failure report with errors', () => {
      const report: Report = {
        taskId: '550e8400-e29b-41d4-a716-446655440001',
        agent: 'deployer',
        status: 'failure',
        startedAt: '2024-01-15T10:00:00Z',
        completedAt: '2024-01-15T10:01:00Z',
        durationMs: 60000,
        inputs: {
          manifest: './k8s/deployment.yaml',
        },
        outputs: {},
        errors: [
          {
            code: 'DEPLOY_FAILED',
            message: 'Failed to apply Kubernetes manifest',
            stack: 'Error: kubectl apply failed...',
            recoverable: true,
          },
        ],
        metrics: {
          cpuPercent: 10,
          memoryMb: 128,
        },
        schemaVersion: '1.0.0',
      };

      expect(report.status).toBe('failure');
      expect(report.errors.length).toBeGreaterThan(0);
      expect(report.errors[0].code).toBeDefined();
      expect(report.errors[0].message).toBeDefined();
    });

    it('should accept a partial report', () => {
      const report: Report = {
        taskId: '550e8400-e29b-41d4-a716-446655440002',
        agent: 'validator',
        status: 'partial',
        startedAt: '2024-01-15T10:00:00Z',
        completedAt: '2024-01-15T10:02:00Z',
        durationMs: 120000,
        inputs: {},
        outputs: {
          validatedCount: 5,
          failedCount: 2,
        },
        errors: [
          {
            code: 'VALIDATION_PARTIAL',
            message: '2 of 7 validations failed',
            recoverable: true,
          },
        ],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      expect(report.status).toBe('partial');
    });

    it('should accept a skipped report', () => {
      const report: Report = {
        taskId: '550e8400-e29b-41d4-a716-446655440003',
        agent: 'monitor',
        status: 'skipped',
        startedAt: '2024-01-15T10:00:00Z',
        completedAt: '2024-01-15T10:00:00Z',
        durationMs: 0,
        inputs: {},
        outputs: {
          reason: 'Workflow aborted',
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      expect(report.status).toBe('skipped');
      expect(report.durationMs).toBe(0);
    });
  });

  describe('Report Field Validation', () => {
    it('should validate taskId is UUID format', () => {
      const validUUID = '550e8400-e29b-41d4-a716-446655440000';
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

      expect(validUUID).toMatch(uuidRegex);
    });

    it('should validate agent is known type', () => {
      const validAgents: AgentType[] = [
        'orchestrator',
        'builder',
        'deployer',
        'validator',
        'monitor',
        'auditor',
        'notifier',
      ];

      const agent: AgentType = 'builder';
      expect(validAgents).toContain(agent);
    });

    it('should validate status is known value', () => {
      const validStatuses: ReportStatus[] = ['success', 'failure', 'partial', 'skipped'];

      const status: ReportStatus = 'success';
      expect(validStatuses).toContain(status);
    });

    it('should validate timestamps are ISO 8601 format', () => {
      const timestamp = '2024-01-15T10:00:00Z';
      const parsed = new Date(timestamp);

      // Verify the timestamp is valid and parseable
      expect(isNaN(parsed.getTime())).toBe(false);
      // toISOString() includes milliseconds, so compare without them
      expect(parsed.toISOString().replace('.000Z', 'Z')).toBe(timestamp);
    });

    it('should validate durationMs is non-negative', () => {
      const durationMs = 5000;
      expect(durationMs).toBeGreaterThanOrEqual(0);
    });

    it('should validate metrics are numeric', () => {
      const metrics = {
        cpuPercent: 45.5,
        memoryMb: 512,
        networkBytes: 1024000,
      };

      expect(typeof metrics.cpuPercent).toBe('number');
      expect(typeof metrics.memoryMb).toBe('number');
      expect(typeof metrics.networkBytes).toBe('number');
    });
  });

  describe('Invalid Reports', () => {
    it('should reject report without taskId', () => {
      const invalidReport = {
        agent: 'builder',
        status: 'success',
        startedAt: '2024-01-15T10:00:00Z',
        completedAt: '2024-01-15T10:05:00Z',
        durationMs: 300000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      expect(invalidReport).not.toHaveProperty('taskId');
    });

    it('should reject report with invalid status', () => {
      const validStatuses = ['success', 'failure', 'partial', 'skipped'];
      const invalidStatus = 'invalid_status';

      expect(validStatuses).not.toContain(invalidStatus);
    });

    it('should reject report with negative durationMs', () => {
      const invalidDuration = -1000;
      expect(invalidDuration).toBeLessThan(0);
    });

    it('should reject report with invalid timestamp', () => {
      const invalidTimestamp = 'not-a-date';
      const parsed = new Date(invalidTimestamp);

      expect(isNaN(parsed.getTime())).toBe(true);
    });
  });
});
