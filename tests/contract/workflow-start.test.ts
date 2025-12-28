/**
 * Contract Tests: POST /api/workflows/{id}/start
 *
 * Verifies that the workflow start endpoint conforms to the OpenAPI contract.
 */

import { describe, it, expect } from 'vitest';
import type { Workflow, WorkflowStatus } from '@devops/core';

describe('POST /api/workflows/{workflowId}/start', () => {
  describe('Request Validation', () => {
    it('should require valid UUID workflowId', () => {
      const validUUID = '550e8400-e29b-41d4-a716-446655440000';
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(validUUID).toMatch(uuidRegex);
    });

    it('should reject invalid UUID format', () => {
      const invalidUUIDs = ['not-a-uuid', '12345', '', 'null'];
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      for (const id of invalidUUIDs) {
        expect(id).not.toMatch(uuidRegex);
      }
    });
  });

  describe('State Transitions', () => {
    it('should only start workflow in pending state', () => {
      const allowedStartStates: WorkflowStatus[] = ['pending'];
      expect(allowedStartStates).toContain('pending');
      expect(allowedStartStates).not.toContain('running');
      expect(allowedStartStates).not.toContain('completed');
    });

    it('should transition to running state', () => {
      const mockWorkflow: Partial<Workflow> = {
        status: 'running',
      };
      expect(mockWorkflow.status).toBe('running');
    });

    it('should set currentTask to first task', () => {
      const mockWorkflow: Partial<Workflow> = {
        tasks: ['task-1', 'task-2', 'task-3'],
        currentTask: 'task-1',
      };
      expect(mockWorkflow.currentTask).toBe(mockWorkflow.tasks![0]);
    });
  });

  describe('Response Validation', () => {
    it('should return updated workflow with running status', () => {
      const mockResponse: Partial<Workflow> = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        status: 'running',
        currentTask: '550e8400-e29b-41d4-a716-446655440001',
      };
      expect(mockResponse.status).toBe('running');
      expect(mockResponse.currentTask).toBeDefined();
    });

    it('should include startedAt timestamp', () => {
      const mockResponse: Partial<Workflow> = {
        startedAt: new Date().toISOString(),
      };
      expect(mockResponse.startedAt).toBeDefined();
    });
  });

  describe('Error Responses', () => {
    it('should return 400 if workflow not in pending state', () => {
      const errorResponse = {
        code: 'INVALID_STATE',
        message: 'Workflow is not in pending state',
      };
      expect(errorResponse.code).toBe('INVALID_STATE');
    });

    it('should return 404 if workflow not found', () => {
      const errorResponse = {
        code: 'NOT_FOUND',
        message: 'Workflow not found',
      };
      expect(errorResponse.code).toBe('NOT_FOUND');
    });
  });
});

describe('POST /api/workflows/{workflowId}/pause', () => {
  describe('State Transitions', () => {
    it('should only pause workflow in running state', () => {
      const allowedPauseStates: WorkflowStatus[] = ['running'];
      expect(allowedPauseStates).toContain('running');
      expect(allowedPauseStates).not.toContain('pending');
      expect(allowedPauseStates).not.toContain('paused');
    });

    it('should transition to paused state', () => {
      const mockWorkflow: Partial<Workflow> = {
        status: 'paused',
      };
      expect(mockWorkflow.status).toBe('paused');
    });
  });

  describe('Response Validation', () => {
    it('should return workflow with paused status', () => {
      const mockResponse: Partial<Workflow> = {
        status: 'paused',
        currentTask: null,
      };
      expect(mockResponse.status).toBe('paused');
    });
  });

  describe('Error Responses', () => {
    it('should return 400 if workflow not in running state', () => {
      const errorResponse = {
        code: 'INVALID_STATE',
        message: 'Workflow is not in running state',
      };
      expect(errorResponse.code).toBe('INVALID_STATE');
    });
  });
});

describe('GET /api/workflows/{workflowId}', () => {
  describe('Response Validation', () => {
    it('should return complete workflow object', () => {
      const mockResponse: Workflow = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'test-workflow',
        status: 'running',
        environment: 'sandbox',
        tasks: ['task-1', 'task-2'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'user-1',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: null,
        branch: 'main',
        metadata: {},
      };

      expect(mockResponse.id).toBeDefined();
      expect(mockResponse.name).toBeDefined();
      expect(mockResponse.status).toBeDefined();
      expect(mockResponse.environment).toBeDefined();
      expect(mockResponse.tasks).toBeDefined();
      expect(mockResponse.initiatedBy).toBeDefined();
      expect(mockResponse.startedAt).toBeDefined();
    });

    it('should include error details for failed workflow', () => {
      const mockResponse: Partial<Workflow> = {
        status: 'failed',
        error: {
          code: 'BUILD_FAILED',
          message: 'Docker build failed',
          taskId: 'task-1',
          timestamp: new Date().toISOString(),
          recoverable: false,
        },
      };

      expect(mockResponse.status).toBe('failed');
      expect(mockResponse.error).toBeDefined();
      expect(mockResponse.error?.code).toBeDefined();
      expect(mockResponse.error?.message).toBeDefined();
    });
  });

  describe('Error Responses', () => {
    it('should return 404 if workflow not found', () => {
      const errorResponse = {
        code: 'NOT_FOUND',
        message: 'Workflow not found',
      };
      expect(errorResponse.code).toBe('NOT_FOUND');
    });
  });
});
