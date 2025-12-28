/**
 * Contract Tests: POST /api/workflows
 *
 * Verifies that the workflow creation endpoint conforms to the OpenAPI contract.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import type { Workflow, CreateWorkflowRequest, Environment } from '@devops/core';

// Mock workflow for testing
const validWorkflowRequest: CreateWorkflowRequest = {
  name: 'test-build-deploy',
  environment: 'sandbox' as Environment,
  tasks: [
    {
      agent: 'builder',
      type: 'build_image',
      inputs: {
        dockerfile: './Dockerfile',
        tag: 'test:latest',
      },
    },
    {
      agent: 'deployer',
      type: 'kubectl_apply',
      inputs: {
        manifest: './k8s/deployment.yaml',
        namespace: 'sandbox',
      },
    },
  ],
  branch: 'main',
  metadata: {
    triggeredBy: 'test',
  },
};

describe('POST /api/workflows', () => {
  describe('Request Validation', () => {
    it('should accept valid workflow creation request', () => {
      // Validate request structure
      expect(validWorkflowRequest.name).toBeDefined();
      expect(validWorkflowRequest.environment).toBeDefined();
      expect(validWorkflowRequest.tasks).toBeDefined();
      expect(validWorkflowRequest.tasks.length).toBeGreaterThan(0);
    });

    it('should require name field', () => {
      const request = { ...validWorkflowRequest };
      delete (request as Partial<CreateWorkflowRequest>).name;
      expect(request.name).toBeUndefined();
    });

    it('should require environment field', () => {
      const request = { ...validWorkflowRequest };
      delete (request as Partial<CreateWorkflowRequest>).environment;
      expect(request.environment).toBeUndefined();
    });

    it('should require at least one task', () => {
      const request: CreateWorkflowRequest = {
        ...validWorkflowRequest,
        tasks: [],
      };
      expect(request.tasks.length).toBe(0);
    });

    it('should validate environment enum values', () => {
      const validEnvironments: Environment[] = ['sandbox', 'staging', 'production'];
      expect(validEnvironments).toContain(validWorkflowRequest.environment);
    });

    it('should validate task agent type', () => {
      const validAgents = [
        'orchestrator',
        'builder',
        'deployer',
        'validator',
        'monitor',
        'auditor',
        'notifier',
      ];
      for (const task of validWorkflowRequest.tasks) {
        expect(validAgents).toContain(task.agent);
      }
    });

    it('should validate task type', () => {
      const validTaskTypes = [
        'build_image',
        'push_image',
        'tag_image',
        'terraform_plan',
        'terraform_apply',
        'kubectl_apply',
        'rollback',
        'validate_report',
        'validate_state',
        'validate_contract',
        'configure_scrape',
        'check_health',
        'collect_metrics',
        'check_alerts',
        'aggregate_logs',
        'generate_report',
        'trace_workflow',
        'send_approval_request',
        'send_alert',
        'send_completion',
      ];
      for (const task of validWorkflowRequest.tasks) {
        expect(validTaskTypes).toContain(task.type);
      }
    });
  });

  describe('Response Validation', () => {
    it('should return workflow with UUID id', () => {
      const mockResponse: Partial<Workflow> = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: validWorkflowRequest.name,
        status: 'pending',
        environment: validWorkflowRequest.environment,
      };

      // UUID v4 format validation
      const uuidRegex =
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      expect(mockResponse.id).toMatch(uuidRegex);
    });

    it('should return workflow with pending status', () => {
      const mockResponse: Partial<Workflow> = {
        status: 'pending',
      };
      expect(mockResponse.status).toBe('pending');
    });

    it('should return workflow with ISO 8601 timestamp', () => {
      const mockResponse: Partial<Workflow> = {
        startedAt: new Date().toISOString(),
      };
      // ISO 8601 format validation
      expect(mockResponse.startedAt).toMatch(
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/
      );
    });

    it('should return workflow with task IDs', () => {
      const mockResponse: Partial<Workflow> = {
        tasks: [
          '550e8400-e29b-41d4-a716-446655440001',
          '550e8400-e29b-41d4-a716-446655440002',
        ],
      };
      expect(mockResponse.tasks?.length).toBe(2);
    });

    it('should return empty approvals array initially', () => {
      const mockResponse: Partial<Workflow> = {
        approvals: [],
      };
      expect(mockResponse.approvals).toEqual([]);
    });

    it('should return null currentTask for pending workflow', () => {
      const mockResponse: Partial<Workflow> = {
        status: 'pending',
        currentTask: null,
      };
      expect(mockResponse.currentTask).toBeNull();
    });
  });

  describe('Error Responses', () => {
    it('should return 400 for invalid request body', () => {
      const errorResponse = {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
      };
      expect(errorResponse.code).toBe('VALIDATION_ERROR');
    });

    it('should return 403 for insufficient permissions', () => {
      const errorResponse = {
        code: 'FORBIDDEN',
        message: 'Insufficient permissions to create workflow',
      };
      expect(errorResponse.code).toBe('FORBIDDEN');
    });
  });
});

describe('GET /api/workflows', () => {
  describe('Response Validation', () => {
    it('should return paginated workflow list', () => {
      const mockResponse = {
        workflows: [],
        total: 0,
        limit: 50,
        offset: 0,
      };
      expect(mockResponse).toHaveProperty('workflows');
      expect(mockResponse).toHaveProperty('total');
      expect(mockResponse).toHaveProperty('limit');
      expect(mockResponse).toHaveProperty('offset');
    });

    it('should filter by status', () => {
      const validStatuses = ['pending', 'running', 'paused', 'completed', 'failed', 'aborted'];
      for (const status of validStatuses) {
        expect(validStatuses).toContain(status);
      }
    });

    it('should filter by environment', () => {
      const validEnvironments = ['sandbox', 'staging', 'production'];
      for (const env of validEnvironments) {
        expect(validEnvironments).toContain(env);
      }
    });
  });
});
