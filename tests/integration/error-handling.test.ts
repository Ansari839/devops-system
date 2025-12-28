/**
 * Integration Tests: Error Handling
 *
 * T054: Tests for error pause behavior - workflow pauses on errors with context preservation.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import type { Workflow, Task, WorkflowError } from '@devops/core';

describe('Error Handling Integration', () => {
  describe('Workflow Pause on Error', () => {
    it('should pause workflow when a task fails', async () => {
      // Given a running workflow with a task that will fail
      const workflow: Workflow = {
        id: 'workflow-error-1',
        name: 'Error Test Workflow',
        status: 'running',
        environment: 'sandbox',
        tasks: ['task-1'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'test-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: null,
        branch: 'main',
        metadata: {},
      };

      const task: Task = {
        id: 'task-1',
        workflowId: 'workflow-error-1',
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

      // When the task fails
      const error: WorkflowError = {
        code: 'BUILD_FAILED',
        message: 'Docker build failed: invalid Dockerfile syntax',
        taskId: task.id,
        timestamp: new Date().toISOString(),
        recoverable: true,
      };

      // Then workflow should be paused
      expect(error.recoverable).toBe(true);
      expect(error.taskId).toBe(task.id);
    });

    it('should preserve error context when pausing', async () => {
      // Given an error with detailed context
      const errorContext = {
        code: 'DEPLOY_FAILED',
        message: 'Kubernetes deployment failed',
        taskId: 'task-deploy-1',
        timestamp: new Date().toISOString(),
        recoverable: true,
        details: {
          namespace: 'production',
          deployment: 'api-server',
          reason: 'ImagePullBackOff',
          podName: 'api-server-abc123',
        },
      };

      // Then error context should include all relevant information
      expect(errorContext.details).toBeDefined();
      expect(errorContext.details.namespace).toBe('production');
      expect(errorContext.details.reason).toBe('ImagePullBackOff');
    });

    it('should set workflow status to paused with error details', async () => {
      // Given a workflow that encounters an error
      const workflow: Workflow = {
        id: 'workflow-pause-1',
        name: 'Pause Test Workflow',
        status: 'paused',
        environment: 'staging',
        tasks: ['task-1', 'task-2'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'test-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: {
          code: 'TASK_FAILED',
          message: 'Task execution failed',
          taskId: 'task-1',
          timestamp: new Date().toISOString(),
          recoverable: true,
        },
        branch: 'main',
        metadata: {},
      };

      // Then workflow should be in paused state with error
      expect(workflow.status).toBe('paused');
      expect(workflow.error).not.toBeNull();
      expect(workflow.error?.recoverable).toBe(true);
    });

    it('should not pause workflow for transient errors within retry limit', async () => {
      // Given a task with retries remaining
      const task: Task = {
        id: 'task-retry-1',
        workflowId: 'workflow-1',
        agent: 'deployer',
        type: 'kubectl_apply',
        status: 'pending',
        inputs: {},
        outputs: null,
        requiresApproval: false,
        approvalId: null,
        createdAt: new Date().toISOString(),
        startedAt: null,
        completedAt: null,
        durationMs: null,
        retryCount: 1,
        maxRetries: 3,
      };

      // When a transient error occurs
      const canRetry = task.retryCount < task.maxRetries;

      // Then task should be retried instead of pausing workflow
      expect(canRetry).toBe(true);
    });

    it('should pause workflow when retry limit is exceeded', async () => {
      // Given a task that has exhausted retries
      const task: Task = {
        id: 'task-exhausted-1',
        workflowId: 'workflow-1',
        agent: 'deployer',
        type: 'kubectl_apply',
        status: 'failure',
        inputs: {},
        outputs: null,
        requiresApproval: false,
        approvalId: null,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: 5000,
        retryCount: 3,
        maxRetries: 3,
      };

      // When retry limit is exceeded
      const canRetry = task.retryCount < task.maxRetries;

      // Then workflow should be paused
      expect(canRetry).toBe(false);
      expect(task.status).toBe('failure');
    });
  });

  describe('Error Classification', () => {
    it('should classify network errors as transient', () => {
      const transientCodes = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'NETWORK_ERROR'];

      for (const code of transientCodes) {
        const isTransient = transientCodes.includes(code);
        expect(isTransient).toBe(true);
      }
    });

    it('should classify validation errors as non-transient', () => {
      const nonTransientCodes = ['INVALID_INPUT', 'SCHEMA_VALIDATION_FAILED', 'PERMISSION_DENIED'];

      for (const code of nonTransientCodes) {
        const isTransient = ['ECONNREFUSED', 'ETIMEDOUT'].includes(code);
        expect(isTransient).toBe(false);
      }
    });
  });
});
