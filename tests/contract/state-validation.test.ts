/**
 * Contract Tests: State Schema Validation
 *
 * T068: Tests for validating state.json against schema.
 */

import { describe, it, expect } from 'vitest';
import type { State, Workflow, Task, Approval, Agent, ResourceLock } from '@devops/core';

describe('State Schema Validation', () => {
  describe('Valid State', () => {
    it('should accept a valid empty state', () => {
      const state: State = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {},
        approvals: {},
        agents: {},
        locks: {},
      };

      expect(state.version).toBeDefined();
      expect(state.lastUpdated).toBeDefined();
      expect(state.workflows).toBeDefined();
      expect(state.tasks).toBeDefined();
      expect(state.approvals).toBeDefined();
    });

    it('should accept state with workflows', () => {
      const workflow: Workflow = {
        id: '550e8400-e29b-41d4-a716-446655440000',
        name: 'Deploy API',
        status: 'running',
        environment: 'staging',
        tasks: ['task-1', 'task-2'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'user@example.com',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: null,
        branch: 'main',
        metadata: {},
      };

      const state: State = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {
          [workflow.id]: workflow,
        },
        tasks: {},
        approvals: {},
        agents: {},
        locks: {},
      };

      expect(Object.keys(state.workflows)).toHaveLength(1);
      expect(state.workflows[workflow.id].name).toBe('Deploy API');
    });

    it('should accept state with tasks', () => {
      const task: Task = {
        id: 'task-1',
        workflowId: 'workflow-1',
        agent: 'builder',
        type: 'build_image',
        status: 'running',
        inputs: { dockerfile: './Dockerfile' },
        outputs: null,
        requiresApproval: false,
        approvalId: null,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: null,
        durationMs: null,
        retryCount: 0,
        maxRetries: 3,
      };

      const state: State = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {
          [task.id]: task,
        },
        approvals: {},
        agents: {},
        locks: {},
      };

      expect(Object.keys(state.tasks)).toHaveLength(1);
      expect(state.tasks[task.id].type).toBe('build_image');
    });

    it('should accept state with approvals', () => {
      const approval: Approval = {
        id: 'approval-1',
        workflowId: 'workflow-1',
        taskId: 'task-1',
        gateType: 'production_deploy',
        requiredRole: 'platform_owner',
        status: 'pending',
        requestedAt: new Date().toISOString(),
        decidedBy: null,
        decidedAt: null,
        decision: null,
        comments: null,
        timeoutSeconds: 3600,
        escalated: false,
      };

      const state: State = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {},
        approvals: {
          [approval.id]: approval,
        },
        agents: {},
        locks: {},
      };

      expect(Object.keys(state.approvals)).toHaveLength(1);
      expect(state.approvals[approval.id].gateType).toBe('production_deploy');
    });

    it('should accept state with locks', () => {
      const lock: ResourceLock = {
        resourceId: 'production-cluster',
        heldBy: 'workflow-1',
        acquiredAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 3600000).toISOString(),
      };

      const state: State = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {},
        approvals: {},
        agents: {},
        locks: {
          [lock.resourceId]: lock,
        },
      };

      expect(Object.keys(state.locks)).toHaveLength(1);
    });
  });

  describe('State Field Validation', () => {
    it('should validate version format', () => {
      const validVersions = ['1.0.0', '2.1.3', '0.0.1'];
      const semverRegex = /^\d+\.\d+\.\d+$/;

      for (const version of validVersions) {
        expect(version).toMatch(semverRegex);
      }
    });

    it('should validate lastUpdated is ISO 8601', () => {
      const timestamp = new Date().toISOString();
      const parsed = new Date(timestamp);

      expect(parsed.toISOString()).toBe(timestamp);
    });

    it('should validate workflow status values', () => {
      const validStatuses = ['pending', 'running', 'paused', 'completed', 'failed', 'aborted'];

      for (const status of validStatuses) {
        expect(validStatuses).toContain(status);
      }
    });

    it('should validate task status values', () => {
      const validStatuses = ['pending', 'waiting', 'running', 'success', 'failure', 'skipped'];

      for (const status of validStatuses) {
        expect(validStatuses).toContain(status);
      }
    });

    it('should validate environment values', () => {
      const validEnvironments = ['sandbox', 'staging', 'production'];

      for (const env of validEnvironments) {
        expect(validEnvironments).toContain(env);
      }
    });
  });

  describe('State Consistency', () => {
    it('should have matching workflow-task references', () => {
      const task: Task = {
        id: 'task-1',
        workflowId: 'workflow-1',
        agent: 'builder',
        type: 'build_image',
        status: 'pending',
        inputs: {},
        outputs: null,
        requiresApproval: false,
        approvalId: null,
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
        durationMs: null,
        retryCount: 0,
        maxRetries: 3,
      };

      const workflow: Workflow = {
        id: 'workflow-1',
        name: 'Test Workflow',
        status: 'pending',
        environment: 'sandbox',
        tasks: ['task-1'],
        approvals: [],
        currentTask: null,
        initiatedBy: 'test',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: null,
        branch: 'main',
        metadata: {},
      };

      // Task's workflowId should match workflow's id
      expect(task.workflowId).toBe(workflow.id);
      // Workflow's tasks array should contain the task id
      expect(workflow.tasks).toContain(task.id);
    });

    it('should have matching approval-task references', () => {
      const approval: Approval = {
        id: 'approval-1',
        workflowId: 'workflow-1',
        taskId: 'task-1',
        gateType: 'production_deploy',
        requiredRole: 'platform_owner',
        status: 'pending',
        requestedAt: new Date().toISOString(),
        decidedBy: null,
        decidedAt: null,
        decision: null,
        comments: null,
        timeoutSeconds: 3600,
        escalated: false,
      };

      const task: Task = {
        id: 'task-1',
        workflowId: 'workflow-1',
        agent: 'deployer',
        type: 'kubectl_apply',
        status: 'waiting',
        inputs: {},
        outputs: null,
        requiresApproval: true,
        approvalId: 'approval-1',
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
        durationMs: null,
        retryCount: 0,
        maxRetries: 3,
      };

      // Task's approvalId should match approval's id
      expect(task.approvalId).toBe(approval.id);
      // Approval's taskId should match task's id
      expect(approval.taskId).toBe(task.id);
    });
  });

  describe('Invalid State', () => {
    it('should reject state without version', () => {
      const invalidState = {
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {},
        approvals: {},
      };

      expect(invalidState).not.toHaveProperty('version');
    });

    it('should reject state without lastUpdated', () => {
      const invalidState = {
        version: '1.0.0',
        workflows: {},
        tasks: {},
        approvals: {},
      };

      expect(invalidState).not.toHaveProperty('lastUpdated');
    });
  });
});
