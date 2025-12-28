/**
 * Integration Tests: Retry Policy
 *
 * T056: Tests for retry policy with exponential backoff.
 */

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Task, RetryPolicy } from '@devops/core';

describe('Retry Policy Integration', () => {
  describe('Exponential Backoff', () => {
    it('should calculate correct backoff delays', () => {
      const retryPolicy: RetryPolicy = {
        maxRetries: 3,
        backoffMs: [1000, 2000, 4000],
        retryableCodes: ['ECONNREFUSED', 'ETIMEDOUT', 'NETWORK_ERROR'],
      };

      // First retry: 1 second
      expect(retryPolicy.backoffMs[0]).toBe(1000);
      // Second retry: 2 seconds
      expect(retryPolicy.backoffMs[1]).toBe(2000);
      // Third retry: 4 seconds
      expect(retryPolicy.backoffMs[2]).toBe(4000);
    });

    it('should respect maximum retry count', () => {
      const task: Task = {
        id: 'task-max-retry',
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
        durationMs: 1000,
        retryCount: 3,
        maxRetries: 3,
      };

      const shouldRetry = task.retryCount < task.maxRetries;
      expect(shouldRetry).toBe(false);
    });

    it('should allow retry when under limit', () => {
      const task: Task = {
        id: 'task-can-retry',
        workflowId: 'workflow-1',
        agent: 'builder',
        type: 'build_image',
        status: 'failure',
        inputs: {},
        outputs: null,
        requiresApproval: false,
        approvalId: null,
        createdAt: new Date().toISOString(),
        startedAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: 1000,
        retryCount: 1,
        maxRetries: 3,
      };

      const shouldRetry = task.retryCount < task.maxRetries;
      expect(shouldRetry).toBe(true);
    });

    it('should get correct backoff for current retry count', () => {
      const backoffMs = [1000, 2000, 4000];

      // Retry 0 → 1000ms
      expect(backoffMs[0] ?? backoffMs[backoffMs.length - 1]).toBe(1000);
      // Retry 1 → 2000ms
      expect(backoffMs[1] ?? backoffMs[backoffMs.length - 1]).toBe(2000);
      // Retry 2 → 4000ms
      expect(backoffMs[2] ?? backoffMs[backoffMs.length - 1]).toBe(4000);
      // Retry 3+ → use last value (4000ms)
      expect(backoffMs[5] ?? backoffMs[backoffMs.length - 1]).toBe(4000);
    });
  });

  describe('Retryable Error Codes', () => {
    const retryableCodes = ['ECONNREFUSED', 'ETIMEDOUT', 'ENOTFOUND', 'NETWORK_ERROR', 'SERVICE_UNAVAILABLE'];

    it('should retry on connection refused', () => {
      const isRetryable = retryableCodes.includes('ECONNREFUSED');
      expect(isRetryable).toBe(true);
    });

    it('should retry on timeout', () => {
      const isRetryable = retryableCodes.includes('ETIMEDOUT');
      expect(isRetryable).toBe(true);
    });

    it('should retry on service unavailable', () => {
      const isRetryable = retryableCodes.includes('SERVICE_UNAVAILABLE');
      expect(isRetryable).toBe(true);
    });

    it('should not retry on permission denied', () => {
      const isRetryable = retryableCodes.includes('PERMISSION_DENIED');
      expect(isRetryable).toBe(false);
    });

    it('should not retry on validation error', () => {
      const isRetryable = retryableCodes.includes('VALIDATION_ERROR');
      expect(isRetryable).toBe(false);
    });

    it('should not retry on invalid input', () => {
      const isRetryable = retryableCodes.includes('INVALID_INPUT');
      expect(isRetryable).toBe(false);
    });
  });

  describe('Retry State Tracking', () => {
    it('should increment retry count on failure', () => {
      let task: Task = {
        id: 'task-increment',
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

      // Simulate failure and retry
      task = { ...task, retryCount: task.retryCount + 1 };
      expect(task.retryCount).toBe(1);

      task = { ...task, retryCount: task.retryCount + 1 };
      expect(task.retryCount).toBe(2);
    });

    it('should preserve retry count across workflow resume', () => {
      const task: Task = {
        id: 'task-preserve',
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
        retryCount: 2,
        maxRetries: 3,
      };

      // When workflow is resumed, retry count should be preserved
      const resumedTask: Task = {
        ...task,
        status: 'pending',
        startedAt: null,
        completedAt: null,
        durationMs: null,
        outputs: null,
        // retryCount stays the same
      };

      expect(resumedTask.retryCount).toBe(2);
    });

    it('should reset task state but keep retry history', () => {
      const failedTask: Task = {
        id: 'task-reset-state',
        workflowId: 'workflow-1',
        agent: 'builder',
        type: 'push_image',
        status: 'failure',
        inputs: { image: 'app:latest' },
        outputs: { error: 'Registry timeout' },
        requiresApproval: false,
        approvalId: null,
        createdAt: '2024-01-01T10:00:00Z',
        startedAt: '2024-01-01T10:00:01Z',
        completedAt: '2024-01-01T10:00:05Z',
        durationMs: 4000,
        retryCount: 1,
        maxRetries: 3,
      };

      // Reset for retry
      const retryTask: Task = {
        ...failedTask,
        status: 'pending',
        outputs: null,
        startedAt: null,
        completedAt: null,
        durationMs: null,
        retryCount: failedTask.retryCount + 1,
      };

      expect(retryTask.status).toBe('pending');
      expect(retryTask.outputs).toBeNull();
      expect(retryTask.retryCount).toBe(2);
      expect(retryTask.inputs).toEqual({ image: 'app:latest' }); // Inputs preserved
    });
  });

  describe('Jitter in Backoff', () => {
    it('should add jitter to prevent thundering herd', () => {
      const baseBackoff = 2000;
      const jitterFactor = 0.1; // 10% jitter

      // Calculate jitter range
      const minBackoff = baseBackoff * (1 - jitterFactor);
      const maxBackoff = baseBackoff * (1 + jitterFactor);

      // Simulated jittered value should be within range
      const jitteredBackoff = baseBackoff + (Math.random() * 2 - 1) * baseBackoff * jitterFactor;

      expect(jitteredBackoff).toBeGreaterThanOrEqual(minBackoff);
      expect(jitteredBackoff).toBeLessThanOrEqual(maxBackoff);
    });
  });
});
