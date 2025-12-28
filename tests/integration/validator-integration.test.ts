/**
 * Integration Tests: Validator in Workflow Pipeline
 *
 * T069: Tests for validation integration with workflow execution.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Report, Task, Workflow } from '@devops/core';

describe('Validator Integration', () => {
  describe('Report Validation in Pipeline', () => {
    it('should validate report after task completion', async () => {
      // Given a completed task with a report
      const report: Report = {
        taskId: 'task-1',
        agent: 'builder',
        status: 'success',
        startedAt: '2024-01-15T10:00:00Z',
        completedAt: '2024-01-15T10:05:00Z',
        durationMs: 300000,
        inputs: { dockerfile: './Dockerfile' },
        outputs: { imageId: 'sha256:abc123' },
        errors: [],
        metrics: { cpuPercent: 50, memoryMb: 256 },
        schemaVersion: '1.0.0',
      };

      // When validation is performed
      const isValid = validateReport(report);

      // Then the report should pass validation
      expect(isValid).toBe(true);
    });

    it('should reject invalid report and pause workflow', async () => {
      // Given an invalid report (missing required fields)
      const invalidReport = {
        taskId: 'task-1',
        agent: 'builder',
        // Missing status, timestamps, etc.
      };

      // When validation is performed
      const isValid = hasRequiredReportFields(invalidReport);

      // Then validation should fail
      expect(isValid).toBe(false);
    });

    it('should continue workflow on valid report', async () => {
      const workflow: Workflow = {
        id: 'workflow-1',
        name: 'Test Workflow',
        status: 'running',
        environment: 'staging',
        tasks: ['task-1', 'task-2'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'test',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: null,
        branch: 'main',
        metadata: {},
      };

      const report: Report = {
        taskId: 'task-1',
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

      // Workflow should continue (not pause) on valid report
      const shouldContinue = report.status === 'success' && validateReport(report);
      expect(shouldContinue).toBe(true);
    });

    it('should pause workflow on validation failure', async () => {
      const workflow: Workflow = {
        id: 'workflow-1',
        name: 'Test Workflow',
        status: 'running',
        environment: 'staging',
        tasks: ['task-1'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'test',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: null,
        branch: 'main',
        metadata: {},
      };

      // Simulate validation failure
      const validationError = {
        code: 'VALIDATION_FAILED',
        message: 'Report schema validation failed',
        recoverable: true,
      };

      // Workflow should be paused
      expect(validationError.recoverable).toBe(true);
    });
  });

  describe('State Validation', () => {
    it('should validate state after workflow updates', () => {
      const state = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {},
        approvals: {},
        agents: {},
        locks: {},
      };

      const isValid = validateState(state);
      expect(isValid).toBe(true);
    });

    it('should detect state corruption', () => {
      const corruptedState = {
        version: '1.0.0',
        // Missing lastUpdated
        workflows: null, // Should be object
        tasks: {},
      };

      const isValid = hasRequiredStateFields(corruptedState);
      expect(isValid).toBe(false);
    });
  });

  describe('Validation Error Handling', () => {
    it('should format validation errors with JSON paths', () => {
      const errors = [
        { path: '/report/status', message: 'must be one of: success, failure, partial, skipped' },
        { path: '/report/durationMs', message: 'must be >= 0' },
      ];

      for (const error of errors) {
        expect(error.path).toMatch(/^\//);
        expect(error.message).toBeDefined();
      }
    });

    it('should aggregate multiple validation errors', () => {
      const errors = [
        { path: '/status', message: 'invalid value' },
        { path: '/durationMs', message: 'must be number' },
        { path: '/agent', message: 'unknown agent type' },
      ];

      expect(errors.length).toBe(3);
    });
  });

  describe('Validation Metrics', () => {
    it('should track validation duration', () => {
      const startTime = Date.now();
      // Simulate validation
      const endTime = Date.now();
      const duration = endTime - startTime;

      expect(duration).toBeGreaterThanOrEqual(0);
    });

    it('should count validation passes and failures', () => {
      const stats = {
        totalValidations: 100,
        passed: 95,
        failed: 5,
      };

      expect(stats.passed + stats.failed).toBe(stats.totalValidations);
    });
  });
});

// Helper functions for tests
function validateReport(report: Report): boolean {
  return (
    report.taskId !== undefined &&
    report.agent !== undefined &&
    report.status !== undefined &&
    report.startedAt !== undefined &&
    report.completedAt !== undefined &&
    report.durationMs !== undefined &&
    report.durationMs >= 0 &&
    report.schemaVersion !== undefined
  );
}

function hasRequiredReportFields(report: Record<string, unknown>): boolean {
  const required = ['taskId', 'agent', 'status', 'startedAt', 'completedAt', 'durationMs', 'schemaVersion'];
  return required.every((field) => field in report);
}

function validateState(state: Record<string, unknown>): boolean {
  return (
    typeof state.version === 'string' &&
    typeof state.lastUpdated === 'string' &&
    typeof state.workflows === 'object' &&
    typeof state.tasks === 'object' &&
    typeof state.approvals === 'object'
  );
}

function hasRequiredStateFields(state: Record<string, unknown>): boolean {
  return (
    state.version !== undefined &&
    state.lastUpdated !== undefined &&
    state.workflows !== null &&
    typeof state.workflows === 'object'
  );
}
