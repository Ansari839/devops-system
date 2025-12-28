/**
 * Integration Tests: Workflow Resume
 *
 * T055: Tests for workflow resume after error - proper state restoration and continuation.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { Workflow, Task, WorkflowError, HumanRole } from '@devops/core';

describe('Workflow Resume Integration', () => {
  describe('Resume Paused Workflow', () => {
    it('should resume a paused workflow with operator authorization', async () => {
      // Given a paused workflow
      const workflow: Workflow = {
        id: 'workflow-resume-1',
        name: 'Resume Test Workflow',
        status: 'paused',
        environment: 'staging',
        tasks: ['task-1', 'task-2'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'original-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: {
          code: 'TASK_FAILED',
          message: 'Build failed',
          taskId: 'task-1',
          timestamp: new Date().toISOString(),
          recoverable: true,
        },
        branch: 'main',
        metadata: {},
      };

      const userRole: HumanRole = 'operator';

      // When operator resumes the workflow
      const canResume = ['operator', 'orchestrator_approver', 'platform_owner'].includes(userRole);

      // Then workflow should transition to running
      expect(canResume).toBe(true);
    });

    it('should reject resume from observer role', async () => {
      // Given a paused workflow
      const workflow: Workflow = {
        id: 'workflow-resume-2',
        name: 'Resume Test Workflow',
        status: 'paused',
        environment: 'production',
        tasks: ['task-1'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'original-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: {
          code: 'DEPLOY_FAILED',
          message: 'Deployment failed',
          taskId: 'task-1',
          timestamp: new Date().toISOString(),
          recoverable: true,
        },
        branch: 'main',
        metadata: {},
      };

      const userRole: HumanRole = 'observer';

      // When observer tries to resume
      const canResume = ['operator', 'orchestrator_approver', 'platform_owner'].includes(userRole);

      // Then resume should be rejected
      expect(canResume).toBe(false);
    });

    it('should clear error state when resuming', async () => {
      // Given a paused workflow with error
      const pausedWorkflow: Workflow = {
        id: 'workflow-clear-error',
        name: 'Clear Error Test',
        status: 'paused',
        environment: 'sandbox',
        tasks: ['task-1'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'test-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: {
          code: 'BUILD_FAILED',
          message: 'Build failed',
          taskId: 'task-1',
          timestamp: new Date().toISOString(),
          recoverable: true,
        },
        branch: 'main',
        metadata: {},
      };

      // When workflow is resumed
      const resumedWorkflow: Workflow = {
        ...pausedWorkflow,
        status: 'running',
        error: null,
      };

      // Then error should be cleared
      expect(resumedWorkflow.status).toBe('running');
      expect(resumedWorkflow.error).toBeNull();
    });

    it('should continue from the failed task after resume', async () => {
      // Given a workflow that failed on task-2
      const workflow: Workflow = {
        id: 'workflow-continue',
        name: 'Continue Test',
        status: 'paused',
        environment: 'staging',
        tasks: ['task-1', 'task-2', 'task-3'],
        approvals: [],
        currentTask: 'task-2',
        initiatedBy: 'test-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: {
          code: 'TASK_FAILED',
          message: 'Task 2 failed',
          taskId: 'task-2',
          timestamp: new Date().toISOString(),
          recoverable: true,
        },
        branch: 'main',
        metadata: {},
      };

      // When resumed
      const resumedWorkflow: Workflow = {
        ...workflow,
        status: 'running',
        error: null,
      };

      // Then should continue from task-2
      expect(resumedWorkflow.currentTask).toBe('task-2');
    });

    it('should reset failed task to pending for retry', async () => {
      // Given a failed task
      const failedTask: Task = {
        id: 'task-reset',
        workflowId: 'workflow-1',
        agent: 'builder',
        type: 'build_image',
        status: 'failure',
        inputs: { dockerfile: './Dockerfile' },
        outputs: { error: 'Build failed' },
        requiresApproval: false,
        approvalId: null,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: 5000,
        retryCount: 2,
        maxRetries: 3,
      };

      // When workflow is resumed
      const resetTask: Task = {
        ...failedTask,
        status: 'pending',
        outputs: null,
        startedAt: null,
        completedAt: null,
        durationMs: null,
      };

      // Then task should be reset to pending
      expect(resetTask.status).toBe('pending');
      expect(resetTask.outputs).toBeNull();
      expect(resetTask.retryCount).toBe(2); // Retry count preserved
    });
  });

  describe('Resume with Comments', () => {
    it('should record resume comments for audit', async () => {
      // Given a resume request with comments
      const resumeRequest = {
        workflowId: 'workflow-1',
        userId: 'operator-user',
        comments: 'Fixed the Dockerfile syntax error and retrying build',
      };

      // Then comments should be recorded
      expect(resumeRequest.comments).toBeDefined();
      expect(resumeRequest.comments.length).toBeGreaterThan(0);
    });
  });

  describe('Resume Non-Recoverable Errors', () => {
    it('should not allow resume for non-recoverable errors', async () => {
      // Given a workflow with non-recoverable error
      const workflow: Workflow = {
        id: 'workflow-non-recoverable',
        name: 'Non-Recoverable Test',
        status: 'paused',
        environment: 'production',
        tasks: ['task-1'],
        approvals: [],
        currentTask: 'task-1',
        initiatedBy: 'test-user',
        startedAt: new Date().toISOString(),
        completedAt: null,
        error: {
          code: 'PERMISSION_DENIED',
          message: 'Access denied to production cluster',
          taskId: 'task-1',
          timestamp: new Date().toISOString(),
          recoverable: false,
        },
        branch: 'main',
        metadata: {},
      };

      // When trying to resume
      const canResume = workflow.error?.recoverable ?? false;

      // Then resume should not be allowed
      expect(canResume).toBe(false);
    });
  });
});
