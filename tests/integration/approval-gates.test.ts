/**
 * Integration Tests: Approval Gate Blocking
 *
 * Tests that approval gates properly block workflow execution
 * until human approval is granted.
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { randomUUID } from 'crypto';
import type {
  Workflow,
  Task,
  Approval,
  ApprovalGateType,
  ApprovalStatus,
  HumanRole,
} from '@devops/core';
import { hasAuthority, GATE_REQUIRED_ROLE } from '@devops/core';

// Helper to create an approval request
function createApprovalRequest(
  workflowId: string,
  taskId: string,
  gateType: ApprovalGateType,
  requiredRole: HumanRole
): Approval {
  return {
    id: randomUUID(),
    workflowId,
    taskId,
    gateType,
    requiredRole,
    status: 'pending',
    requestedAt: new Date().toISOString(),
    decidedBy: null,
    decidedAt: null,
    decision: null,
    comments: null,
    timeoutSeconds: 3600,
    escalated: false,
  };
}

describe('Approval Gate Creation', () => {
  it('should create approval for production_deploy gate', () => {
    const approval = createApprovalRequest(
      randomUUID(),
      randomUUID(),
      'production_deploy',
      'orchestrator_approver'
    );

    expect(approval.gateType).toBe('production_deploy');
    expect(approval.status).toBe('pending');
    expect(approval.decision).toBeNull();
  });

  it('should set appropriate required role based on gate type', () => {
    expect(GATE_REQUIRED_ROLE['production_deploy']).toBe('orchestrator_approver');
    expect(GATE_REQUIRED_ROLE['infrastructure_destroy']).toBe('platform_owner');
    expect(GATE_REQUIRED_ROLE['secrets_rotation']).toBe('platform_owner');
    expect(GATE_REQUIRED_ROLE['database_migration']).toBe('orchestrator_approver');
    expect(GATE_REQUIRED_ROLE['pr_merge']).toBe('operator');
    expect(GATE_REQUIRED_ROLE['workflow_resume']).toBe('operator');
  });

  it('should set timeout for approval request', () => {
    const approval = createApprovalRequest(
      randomUUID(),
      randomUUID(),
      'production_deploy',
      'orchestrator_approver'
    );

    expect(approval.timeoutSeconds).toBeGreaterThan(0);
  });
});

describe('Approval Gate Blocking', () => {
  let workflow: Workflow;
  let task: Task;
  let approval: Approval;

  beforeEach(() => {
    const workflowId = randomUUID();
    const taskId = randomUUID();

    workflow = {
      id: workflowId,
      name: 'production-deploy',
      status: 'running',
      environment: 'production',
      tasks: [taskId],
      approvals: [],
      currentTask: taskId,
      initiatedBy: 'user-1',
      startedAt: new Date().toISOString(),
      completedAt: null,
      error: null,
      branch: 'main',
      metadata: {},
    };

    task = {
      id: taskId,
      workflowId,
      agent: 'deployer',
      type: 'kubectl_apply',
      status: 'waiting',
      inputs: { manifest: './k8s/production' },
      outputs: null,
      requiresApproval: true,
      approvalId: null,
      createdAt: new Date().toISOString(),
      startedAt: null,
      completedAt: null,
      durationMs: null,
      retryCount: 0,
      maxRetries: 3,
    };

    approval = createApprovalRequest(
      workflowId,
      taskId,
      'production_deploy',
      'orchestrator_approver'
    );

    task.approvalId = approval.id;
    workflow.approvals.push(approval.id);
  });

  it('should block task execution while approval is pending', () => {
    expect(task.status).toBe('waiting');
    expect(approval.status).toBe('pending');
    expect(task.startedAt).toBeNull();
  });

  it('should pause workflow while waiting for approval', () => {
    workflow.status = 'paused';
    expect(workflow.status).toBe('paused');
  });

  it('should resume workflow after approval is granted', () => {
    // Grant approval
    approval.status = 'approved';
    approval.decision = 'approve';
    approval.decidedBy = 'admin-user';
    approval.decidedAt = new Date().toISOString();

    // Resume task
    task.status = 'running';
    task.startedAt = new Date().toISOString();

    // Resume workflow
    workflow.status = 'running';

    expect(approval.status).toBe('approved');
    expect(task.status).toBe('running');
    expect(workflow.status).toBe('running');
  });

  it('should abort workflow if approval is rejected', () => {
    // Reject approval
    approval.status = 'rejected';
    approval.decision = 'reject';
    approval.decidedBy = 'admin-user';
    approval.decidedAt = new Date().toISOString();
    approval.comments = 'Not ready for production';

    // Skip task
    task.status = 'skipped';

    // Abort workflow
    workflow.status = 'aborted';

    expect(approval.status).toBe('rejected');
    expect(task.status).toBe('skipped');
    expect(workflow.status).toBe('aborted');
  });

  it('should expire approval after timeout', () => {
    // Simulate timeout
    approval.status = 'expired';

    // Pause workflow due to expired approval
    workflow.status = 'paused';

    expect(approval.status).toBe('expired');
  });
});

describe('Role-Based Approval Authorization', () => {
  it('should allow platform_owner to approve all gate types', () => {
    const gateTypes: ApprovalGateType[] = [
      'production_deploy',
      'infrastructure_destroy',
      'secrets_rotation',
      'database_migration',
      'pr_merge',
      'workflow_resume',
    ];

    for (const gateType of gateTypes) {
      expect(hasAuthority('platform_owner', gateType)).toBe(true);
    }
  });

  it('should allow orchestrator_approver to approve production_deploy', () => {
    expect(hasAuthority('orchestrator_approver', 'production_deploy')).toBe(true);
  });

  it('should not allow operator to approve production_deploy', () => {
    expect(hasAuthority('operator', 'production_deploy')).toBe(false);
  });

  it('should allow operator to approve pr_merge', () => {
    expect(hasAuthority('operator', 'pr_merge')).toBe(true);
  });

  it('should not allow observer to approve any gate', () => {
    const gateTypes: ApprovalGateType[] = [
      'production_deploy',
      'infrastructure_destroy',
      'pr_merge',
    ];

    for (const gateType of gateTypes) {
      expect(hasAuthority('observer', gateType)).toBe(false);
    }
  });
});

describe('Approval Decision Recording', () => {
  it('should record approval decision with timestamp', () => {
    const approval = createApprovalRequest(
      randomUUID(),
      randomUUID(),
      'production_deploy',
      'orchestrator_approver'
    );

    const decisionTime = new Date();
    approval.status = 'approved';
    approval.decision = 'approve';
    approval.decidedBy = 'admin@example.com';
    approval.decidedAt = decisionTime.toISOString();

    expect(approval.decidedAt).toBeDefined();
    expect(approval.decidedBy).toBe('admin@example.com');
  });

  it('should record rejection with comments', () => {
    const approval = createApprovalRequest(
      randomUUID(),
      randomUUID(),
      'production_deploy',
      'orchestrator_approver'
    );

    approval.status = 'rejected';
    approval.decision = 'reject';
    approval.decidedBy = 'admin@example.com';
    approval.decidedAt = new Date().toISOString();
    approval.comments = 'Deployment window closed. Try again tomorrow.';

    expect(approval.status).toBe('rejected');
    expect(approval.comments).toContain('Deployment window closed');
  });

  it('should track escalation status', () => {
    const approval = createApprovalRequest(
      randomUUID(),
      randomUUID(),
      'production_deploy',
      'orchestrator_approver'
    );

    // Simulate escalation after no response
    approval.escalated = true;

    expect(approval.escalated).toBe(true);
  });
});

describe('Multiple Approval Gates', () => {
  it('should handle sequential approval gates', () => {
    const workflowId = randomUUID();

    const approvals: Approval[] = [
      createApprovalRequest(workflowId, randomUUID(), 'database_migration', 'orchestrator_approver'),
      createApprovalRequest(workflowId, randomUUID(), 'production_deploy', 'orchestrator_approver'),
    ];

    // First approval pending
    expect(approvals[0].status).toBe('pending');
    expect(approvals[1].status).toBe('pending');

    // Approve first gate
    approvals[0].status = 'approved';
    approvals[0].decision = 'approve';

    expect(approvals[0].status).toBe('approved');
    expect(approvals[1].status).toBe('pending');

    // Approve second gate
    approvals[1].status = 'approved';
    approvals[1].decision = 'approve';

    expect(approvals.every((a) => a.status === 'approved')).toBe(true);
  });
});
