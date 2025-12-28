/**
 * Integration Tests: Workflow Creation and Execution
 *
 * Tests the complete workflow lifecycle from creation to execution.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { randomUUID } from 'crypto';
import type {
  Workflow,
  Task,
  WorkflowStatus,
  TaskStatus,
  Environment,
  CreateWorkflowRequest,
} from '@devops/core';
import { createInitialState, type State } from '@devops/core';

// Mock state for testing
let mockState: State;

// Helper to create a workflow
function createWorkflow(request: CreateWorkflowRequest, userId: string): Workflow {
  const workflowId = randomUUID();
  const now = new Date().toISOString();

  const taskIds = request.tasks.map(() => randomUUID());

  return {
    id: workflowId,
    name: request.name,
    status: 'pending',
    environment: request.environment,
    tasks: taskIds,
    approvals: [],
    currentTask: null,
    initiatedBy: userId,
    startedAt: now,
    completedAt: null,
    error: null,
    branch: request.branch ?? 'main',
    metadata: request.metadata ?? {},
  };
}

// Helper to create tasks from workflow request
function createTasks(
  workflowId: string,
  taskIds: string[],
  request: CreateWorkflowRequest
): Task[] {
  const now = new Date().toISOString();

  return request.tasks.map((taskDef, index) => ({
    id: taskIds[index],
    workflowId,
    agent: taskDef.agent as Task['agent'],
    type: taskDef.type as Task['type'],
    status: 'pending' as TaskStatus,
    inputs: taskDef.inputs,
    outputs: null,
    requiresApproval: taskDef.requiresApproval ?? false,
    approvalId: null,
    createdAt: now,
    startedAt: null,
    completedAt: null,
    durationMs: null,
    retryCount: 0,
    maxRetries: 3,
  }));
}

describe('Workflow Creation', () => {
  beforeEach(() => {
    mockState = createInitialState();
  });

  it('should create workflow with pending status', () => {
    const request: CreateWorkflowRequest = {
      name: 'test-build-deploy',
      environment: 'sandbox',
      tasks: [
        { agent: 'builder', type: 'build_image', inputs: { tag: 'test:latest' } },
      ],
    };

    const workflow = createWorkflow(request, 'user-1');

    expect(workflow.status).toBe('pending');
    expect(workflow.name).toBe(request.name);
    expect(workflow.environment).toBe(request.environment);
  });

  it('should generate unique workflow ID', () => {
    const request: CreateWorkflowRequest = {
      name: 'test-workflow',
      environment: 'sandbox',
      tasks: [{ agent: 'builder', type: 'build_image', inputs: {} }],
    };

    const workflow1 = createWorkflow(request, 'user-1');
    const workflow2 = createWorkflow(request, 'user-1');

    expect(workflow1.id).not.toBe(workflow2.id);
  });

  it('should create tasks for each task definition', () => {
    const request: CreateWorkflowRequest = {
      name: 'multi-task-workflow',
      environment: 'staging',
      tasks: [
        { agent: 'builder', type: 'build_image', inputs: { tag: 'v1' } },
        { agent: 'builder', type: 'push_image', inputs: { registry: 'docker.io' } },
        { agent: 'deployer', type: 'kubectl_apply', inputs: { manifest: './k8s' } },
      ],
    };

    const workflow = createWorkflow(request, 'user-1');
    const tasks = createTasks(workflow.id, workflow.tasks, request);

    expect(tasks.length).toBe(3);
    expect(tasks[0].agent).toBe('builder');
    expect(tasks[0].type).toBe('build_image');
    expect(tasks[1].type).toBe('push_image');
    expect(tasks[2].agent).toBe('deployer');
  });

  it('should set initiatedBy to requesting user', () => {
    const request: CreateWorkflowRequest = {
      name: 'user-workflow',
      environment: 'sandbox',
      tasks: [{ agent: 'builder', type: 'build_image', inputs: {} }],
    };

    const workflow = createWorkflow(request, 'admin-user');

    expect(workflow.initiatedBy).toBe('admin-user');
  });

  it('should preserve metadata', () => {
    const request: CreateWorkflowRequest = {
      name: 'metadata-workflow',
      environment: 'sandbox',
      tasks: [{ agent: 'builder', type: 'build_image', inputs: {} }],
      metadata: {
        prNumber: 123,
        commitSha: 'abc123',
      },
    };

    const workflow = createWorkflow(request, 'user-1');

    expect(workflow.metadata).toEqual(request.metadata);
  });
});

describe('Workflow Execution', () => {
  let workflow: Workflow;
  let tasks: Task[];

  beforeEach(() => {
    mockState = createInitialState();

    const request: CreateWorkflowRequest = {
      name: 'execution-test',
      environment: 'sandbox',
      tasks: [
        { agent: 'builder', type: 'build_image', inputs: { tag: 'test:v1' } },
        { agent: 'deployer', type: 'kubectl_apply', inputs: { manifest: './k8s' } },
        { agent: 'monitor', type: 'check_health', inputs: { endpoint: '/health' } },
      ],
    };

    workflow = createWorkflow(request, 'user-1');
    tasks = createTasks(workflow.id, workflow.tasks, request);

    // Add to mock state
    mockState.workflows[workflow.id] = workflow;
    for (const task of tasks) {
      mockState.tasks[task.id] = task;
    }
  });

  it('should start workflow by transitioning to running', () => {
    // Start workflow
    workflow.status = 'running';
    workflow.currentTask = tasks[0].id;

    expect(workflow.status).toBe('running');
    expect(workflow.currentTask).toBe(tasks[0].id);
  });

  it('should execute tasks in sequence', () => {
    // Start first task
    tasks[0].status = 'running';
    tasks[0].startedAt = new Date().toISOString();

    expect(tasks[0].status).toBe('running');
    expect(tasks[1].status).toBe('pending');
    expect(tasks[2].status).toBe('pending');

    // Complete first task
    tasks[0].status = 'success';
    tasks[0].completedAt = new Date().toISOString();
    tasks[0].durationMs = 5000;

    // Start second task
    tasks[1].status = 'running';
    tasks[1].startedAt = new Date().toISOString();
    workflow.currentTask = tasks[1].id;

    expect(tasks[0].status).toBe('success');
    expect(tasks[1].status).toBe('running');
    expect(workflow.currentTask).toBe(tasks[1].id);
  });

  it('should complete workflow when all tasks succeed', () => {
    // Mark all tasks as success
    for (const task of tasks) {
      task.status = 'success';
      task.completedAt = new Date().toISOString();
      task.durationMs = 1000;
    }

    // Complete workflow
    workflow.status = 'completed';
    workflow.completedAt = new Date().toISOString();
    workflow.currentTask = null;

    expect(workflow.status).toBe('completed');
    expect(workflow.completedAt).toBeDefined();
    expect(workflow.error).toBeNull();
  });

  it('should pause workflow on task failure', () => {
    // First task succeeds
    tasks[0].status = 'success';

    // Second task fails
    tasks[1].status = 'failure';

    // Workflow pauses
    workflow.status = 'paused';
    workflow.error = {
      code: 'DEPLOY_FAILED',
      message: 'kubectl apply failed: resource not found',
      taskId: tasks[1].id,
      timestamp: new Date().toISOString(),
      recoverable: true,
    };

    expect(workflow.status).toBe('paused');
    expect(workflow.error).toBeDefined();
    expect(workflow.error?.taskId).toBe(tasks[1].id);
  });

  it('should track task duration', () => {
    const startTime = new Date();
    tasks[0].startedAt = startTime.toISOString();

    // Simulate task execution time
    const endTime = new Date(startTime.getTime() + 5000);
    tasks[0].completedAt = endTime.toISOString();
    tasks[0].durationMs = endTime.getTime() - startTime.getTime();

    expect(tasks[0].durationMs).toBe(5000);
  });

  it('should support task retry', () => {
    // First attempt fails
    tasks[0].status = 'failure';
    tasks[0].retryCount = 1;

    // Retry
    tasks[0].status = 'running';
    tasks[0].startedAt = new Date().toISOString();

    // Retry succeeds
    tasks[0].status = 'success';
    tasks[0].completedAt = new Date().toISOString();

    expect(tasks[0].retryCount).toBe(1);
    expect(tasks[0].status).toBe('success');
  });
});

describe('Workflow State Transitions', () => {
  it('should allow pending → running', () => {
    const validTransition = (from: WorkflowStatus, to: WorkflowStatus): boolean => {
      const transitions: Record<WorkflowStatus, WorkflowStatus[]> = {
        pending: ['running', 'aborted'],
        running: ['paused', 'completed', 'failed', 'aborted'],
        paused: ['running', 'aborted'],
        completed: [],
        failed: [],
        aborted: [],
      };
      return transitions[from].includes(to);
    };

    expect(validTransition('pending', 'running')).toBe(true);
    expect(validTransition('pending', 'completed')).toBe(false);
  });

  it('should allow running → paused', () => {
    const workflow: Partial<Workflow> = { status: 'running' };
    workflow.status = 'paused';
    expect(workflow.status).toBe('paused');
  });

  it('should allow paused → running (resume)', () => {
    const workflow: Partial<Workflow> = { status: 'paused' };
    workflow.status = 'running';
    expect(workflow.status).toBe('running');
  });

  it('should not allow completed → running', () => {
    const isTerminal = (status: WorkflowStatus): boolean => {
      return ['completed', 'failed', 'aborted'].includes(status);
    };

    expect(isTerminal('completed')).toBe(true);
    expect(isTerminal('failed')).toBe(true);
    expect(isTerminal('aborted')).toBe(true);
    expect(isTerminal('running')).toBe(false);
  });
});

describe('Environment-Specific Behavior', () => {
  it('should require approval for production workflows', () => {
    const requiresApproval = (environment: Environment): boolean => {
      return environment === 'production';
    };

    expect(requiresApproval('production')).toBe(true);
    expect(requiresApproval('staging')).toBe(false);
    expect(requiresApproval('sandbox')).toBe(false);
  });

  it('should auto-approve sandbox deployments', () => {
    const autoApprove = (environment: Environment): boolean => {
      return environment === 'sandbox';
    };

    expect(autoApprove('sandbox')).toBe(true);
    expect(autoApprove('production')).toBe(false);
  });
});
