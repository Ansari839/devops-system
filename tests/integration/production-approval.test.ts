/**
 * Integration Test: Production Approval Gate
 *
 * T103: Tests production approval gates for deployments.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/** Approval status */
type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/** Human roles for approval */
type HumanRole = 'developer' | 'lead' | 'security' | 'ops' | 'admin';

/** Environment types */
type Environment = 'development' | 'staging' | 'production';

/** Approval gate types */
type ApprovalGateType = 'human' | 'automated' | 'security_scan' | 'test_coverage';

/** Approval decision */
interface ApprovalDecision {
  approved: boolean;
  approver: string;
  role: HumanRole;
  comment?: string;
  timestamp: string;
}

/** Approval gate configuration */
interface ApprovalGateConfig {
  type: ApprovalGateType;
  requiredRole?: HumanRole;
  minApprovers?: number;
  expirationMs?: number;
  autoApproveBelow?: number; // Auto-approve if risk score below this
}

/** Approval request */
interface ApprovalRequest {
  id: string;
  workflowId: string;
  taskId: string;
  environment: Environment;
  gateType: ApprovalGateType;
  requiredRole: HumanRole;
  status: ApprovalStatus;
  createdAt: string;
  expiresAt?: string;
  decisions: ApprovalDecision[];
  minApprovers: number;
  metadata?: Record<string, unknown>;
}

/** Role authority levels */
const ROLE_AUTHORITY: Record<HumanRole, number> = {
  developer: 10,
  lead: 20,
  security: 30,
  ops: 40,
  admin: 50,
};

/** Gate required roles by environment */
const PRODUCTION_GATE_CONFIG: Record<Environment, ApprovalGateConfig | null> = {
  development: null, // No gate required
  staging: {
    type: 'human',
    requiredRole: 'lead',
    minApprovers: 1,
    expirationMs: 86400000, // 24 hours
  },
  production: {
    type: 'human',
    requiredRole: 'ops',
    minApprovers: 2,
    expirationMs: 43200000, // 12 hours
  },
};

/** Mock Approval Manager */
class MockApprovalManager {
  private approvals: Map<string, ApprovalRequest> = new Map();
  private idCounter = 0;

  /** Create a new approval request */
  async createApprovalRequest(
    workflowId: string,
    taskId: string,
    environment: Environment,
    metadata?: Record<string, unknown>
  ): Promise<ApprovalRequest | null> {
    const config = PRODUCTION_GATE_CONFIG[environment];

    if (!config) {
      // No approval required for this environment
      return null;
    }

    const id = `approval-${++this.idCounter}`;
    const now = new Date();
    const expiresAt = config.expirationMs
      ? new Date(now.getTime() + config.expirationMs).toISOString()
      : undefined;

    const request: ApprovalRequest = {
      id,
      workflowId,
      taskId,
      environment,
      gateType: config.type,
      requiredRole: config.requiredRole!,
      status: 'pending',
      createdAt: now.toISOString(),
      expiresAt,
      decisions: [],
      minApprovers: config.minApprovers ?? 1,
      metadata,
    };

    this.approvals.set(id, request);
    return request;
  }

  /** Submit an approval decision */
  async submitDecision(
    approvalId: string,
    approver: string,
    role: HumanRole,
    approved: boolean,
    comment?: string
  ): Promise<{ success: boolean; approval: ApprovalRequest | null; error?: string }> {
    const request = this.approvals.get(approvalId);

    if (!request) {
      return { success: false, approval: null, error: 'Approval request not found' };
    }

    if (request.status !== 'pending') {
      return { success: false, approval: request, error: `Approval already ${request.status}` };
    }

    // Check if expired
    if (request.expiresAt && new Date(request.expiresAt) < new Date()) {
      request.status = 'expired';
      return { success: false, approval: request, error: 'Approval request has expired' };
    }

    // Check role authority
    if (ROLE_AUTHORITY[role] < ROLE_AUTHORITY[request.requiredRole]) {
      return {
        success: false,
        approval: request,
        error: `Role ${role} does not have authority to approve. Required: ${request.requiredRole} or higher`,
      };
    }

    // Check for duplicate approver
    if (request.decisions.some(d => d.approver === approver)) {
      return { success: false, approval: request, error: 'Approver has already submitted a decision' };
    }

    // Add decision
    const decision: ApprovalDecision = {
      approved,
      approver,
      role,
      comment,
      timestamp: new Date().toISOString(),
    };
    request.decisions.push(decision);

    // If rejected, immediately reject the request
    if (!approved) {
      request.status = 'rejected';
      return { success: true, approval: request };
    }

    // Check if we have enough approvals
    const approvedCount = request.decisions.filter(d => d.approved).length;
    if (approvedCount >= request.minApprovers) {
      request.status = 'approved';
    }

    return { success: true, approval: request };
  }

  /** Get approval by ID */
  getApproval(approvalId: string): ApprovalRequest | undefined {
    return this.approvals.get(approvalId);
  }

  /** Get pending approvals for environment */
  getPendingApprovals(environment?: Environment): ApprovalRequest[] {
    const all = Array.from(this.approvals.values());
    return all.filter(a => {
      const isPending = a.status === 'pending';
      const matchesEnv = !environment || a.environment === environment;
      return isPending && matchesEnv;
    });
  }

  /** Check if approval is required for environment */
  isApprovalRequired(environment: Environment): boolean {
    return PRODUCTION_GATE_CONFIG[environment] !== null;
  }

  /** Check if deployment can proceed */
  canProceed(approvalId: string): boolean {
    const request = this.approvals.get(approvalId);
    return request?.status === 'approved';
  }

  /** Expire old approvals */
  expireOldApprovals(): number {
    let expired = 0;
    const now = new Date();

    for (const approval of this.approvals.values()) {
      if (approval.status === 'pending' && approval.expiresAt) {
        if (new Date(approval.expiresAt) < now) {
          approval.status = 'expired';
          expired++;
        }
      }
    }

    return expired;
  }

  /** Reset for tests */
  reset(): void {
    this.approvals.clear();
    this.idCounter = 0;
  }
}

/** Mock deployment that integrates with approval */
class MockDeploymentWithApproval {
  private approvalManager: MockApprovalManager;

  constructor(approvalManager: MockApprovalManager) {
    this.approvalManager = approvalManager;
  }

  async deploy(
    workflowId: string,
    taskId: string,
    environment: Environment,
    manifests: unknown[]
  ): Promise<{
    status: 'deployed' | 'pending_approval' | 'rejected' | 'error';
    approvalId?: string;
    message: string;
  }> {
    // Check if approval is required
    if (!this.approvalManager.isApprovalRequired(environment)) {
      // No approval needed, proceed with deployment
      return {
        status: 'deployed',
        message: `Deployed ${manifests.length} resources to ${environment}`,
      };
    }

    // Create approval request
    const approval = await this.approvalManager.createApprovalRequest(
      workflowId,
      taskId,
      environment,
      { resourceCount: manifests.length }
    );

    if (!approval) {
      return {
        status: 'deployed',
        message: `Deployed ${manifests.length} resources to ${environment}`,
      };
    }

    return {
      status: 'pending_approval',
      approvalId: approval.id,
      message: `Deployment to ${environment} requires ${approval.minApprovers} approval(s) from ${approval.requiredRole} or higher`,
    };
  }

  async continueDeployment(
    approvalId: string,
    manifests: unknown[]
  ): Promise<{
    status: 'deployed' | 'pending_approval' | 'rejected' | 'error';
    message: string;
  }> {
    const approval = this.approvalManager.getApproval(approvalId);

    if (!approval) {
      return {
        status: 'error',
        message: 'Approval not found',
      };
    }

    switch (approval.status) {
      case 'approved':
        return {
          status: 'deployed',
          message: `Deployed ${manifests.length} resources to ${approval.environment}`,
        };
      case 'pending':
        return {
          status: 'pending_approval',
          message: `Still waiting for approval. ${approval.decisions.length}/${approval.minApprovers} approvals received`,
        };
      case 'rejected':
        const rejector = approval.decisions.find(d => !d.approved);
        return {
          status: 'rejected',
          message: `Deployment rejected by ${rejector?.approver}: ${rejector?.comment ?? 'No reason provided'}`,
        };
      case 'expired':
        return {
          status: 'error',
          message: 'Approval request has expired',
        };
      default:
        return {
          status: 'error',
          message: 'Unknown approval status',
        };
    }
  }
}

describe('Production Approval Gate Integration Tests (T103)', () => {
  let approvalManager: MockApprovalManager;
  let deploymentService: MockDeploymentWithApproval;

  const sampleManifests = [
    { kind: 'Deployment', name: 'myapp' },
    { kind: 'Service', name: 'myapp-svc' },
  ];

  beforeEach(() => {
    approvalManager = new MockApprovalManager();
    deploymentService = new MockDeploymentWithApproval(approvalManager);
  });

  afterEach(() => {
    approvalManager.reset();
  });

  describe('Approval Requirement by Environment', () => {
    it('should not require approval for development', () => {
      expect(approvalManager.isApprovalRequired('development')).toBe(false);
    });

    it('should require approval for staging', () => {
      expect(approvalManager.isApprovalRequired('staging')).toBe(true);
    });

    it('should require approval for production', () => {
      expect(approvalManager.isApprovalRequired('production')).toBe(true);
    });
  });

  describe('Development Deployment (No Approval)', () => {
    it('should deploy directly without approval', async () => {
      const result = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'development',
        sampleManifests
      );

      expect(result.status).toBe('deployed');
      expect(result.approvalId).toBeUndefined();
      expect(result.message).toContain('Deployed 2 resources');
    });
  });

  describe('Staging Deployment (Single Approval)', () => {
    it('should require approval for staging deployment', async () => {
      const result = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      expect(result.status).toBe('pending_approval');
      expect(result.approvalId).toBeDefined();
      expect(result.message).toContain('1 approval(s)');
      expect(result.message).toContain('lead');
    });

    it('should proceed after lead approval', async () => {
      // Start deployment
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      // Approve as lead
      const approvalResult = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'tech-lead@example.com',
        'lead',
        true,
        'LGTM'
      );

      expect(approvalResult.success).toBe(true);
      expect(approvalResult.approval?.status).toBe('approved');

      // Continue deployment
      const continueResult = await deploymentService.continueDeployment(
        deployResult.approvalId!,
        sampleManifests
      );

      expect(continueResult.status).toBe('deployed');
    });

    it('should allow developer to approve with lead role', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      // Developer cannot approve
      const devResult = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'dev@example.com',
        'developer',
        true
      );

      expect(devResult.success).toBe(false);
      expect(devResult.error).toContain('does not have authority');

      // But lead can
      const leadResult = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'lead@example.com',
        'lead',
        true
      );

      expect(leadResult.success).toBe(true);
    });
  });

  describe('Production Deployment (Dual Approval)', () => {
    it('should require 2 approvals for production', async () => {
      const result = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      expect(result.status).toBe('pending_approval');
      expect(result.message).toContain('2 approval(s)');
      expect(result.message).toContain('ops');
    });

    it('should remain pending after single approval', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      // First approval
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops1@example.com',
        'ops',
        true
      );

      const approval = approvalManager.getApproval(deployResult.approvalId!);
      expect(approval?.status).toBe('pending');

      // Check continue status
      const continueResult = await deploymentService.continueDeployment(
        deployResult.approvalId!,
        sampleManifests
      );

      expect(continueResult.status).toBe('pending_approval');
      expect(continueResult.message).toContain('1/2 approvals');
    });

    it('should proceed after dual approval', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      // First approval
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops1@example.com',
        'ops',
        true
      );

      // Second approval
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops2@example.com',
        'ops',
        true,
        'Approved after review'
      );

      const approval = approvalManager.getApproval(deployResult.approvalId!);
      expect(approval?.status).toBe('approved');
      expect(approval?.decisions).toHaveLength(2);

      // Continue deployment
      const continueResult = await deploymentService.continueDeployment(
        deployResult.approvalId!,
        sampleManifests
      );

      expect(continueResult.status).toBe('deployed');
    });

    it('should allow admin to approve production', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      // Both approvals from admin
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'admin1@example.com',
        'admin',
        true
      );

      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'admin2@example.com',
        'admin',
        true
      );

      const approval = approvalManager.getApproval(deployResult.approvalId!);
      expect(approval?.status).toBe('approved');
    });
  });

  describe('Rejection Flow', () => {
    it('should immediately reject on rejection', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      // Reject
      const rejectResult = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops@example.com',
        'ops',
        false,
        'Security concerns'
      );

      expect(rejectResult.success).toBe(true);
      expect(rejectResult.approval?.status).toBe('rejected');

      // Check continue status
      const continueResult = await deploymentService.continueDeployment(
        deployResult.approvalId!,
        sampleManifests
      );

      expect(continueResult.status).toBe('rejected');
      expect(continueResult.message).toContain('ops@example.com');
      expect(continueResult.message).toContain('Security concerns');
    });

    it('should reject even after partial approvals', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      // First approval
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops1@example.com',
        'ops',
        true
      );

      // Second reviewer rejects
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops2@example.com',
        'ops',
        false,
        'Not ready for production'
      );

      const approval = approvalManager.getApproval(deployResult.approvalId!);
      expect(approval?.status).toBe('rejected');
    });
  });

  describe('Duplicate Approvals', () => {
    it('should prevent same person approving twice', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      // First approval
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops@example.com',
        'ops',
        true
      );

      // Same person tries again
      const duplicateResult = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'ops@example.com',
        'ops',
        true
      );

      expect(duplicateResult.success).toBe(false);
      expect(duplicateResult.error).toContain('already submitted');
    });
  });

  describe('Expiration', () => {
    it('should track expiration time', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'production',
        sampleManifests
      );

      const approval = approvalManager.getApproval(deployResult.approvalId!);
      expect(approval?.expiresAt).toBeDefined();

      // Production has 12 hour expiration
      const expiresAt = new Date(approval!.expiresAt!);
      const createdAt = new Date(approval!.createdAt);
      const diffMs = expiresAt.getTime() - createdAt.getTime();

      expect(diffMs).toBe(43200000); // 12 hours
    });

    it('should not allow approval after expiration', async () => {
      // Create approval
      const approval = await approvalManager.createApprovalRequest(
        'wf-123',
        'task-456',
        'production'
      );

      // Manually expire it by setting expiresAt to past
      (approval as any).expiresAt = new Date(Date.now() - 1000).toISOString();

      // Try to approve
      const result = await approvalManager.submitDecision(
        approval!.id,
        'ops@example.com',
        'ops',
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('expired');
      expect(result.approval?.status).toBe('expired');
    });
  });

  describe('Pending Approvals Query', () => {
    it('should list pending approvals', async () => {
      // Create multiple approvals
      await deploymentService.deploy('wf-1', 'task-1', 'production', sampleManifests);
      await deploymentService.deploy('wf-2', 'task-2', 'staging', sampleManifests);
      await deploymentService.deploy('wf-3', 'task-3', 'production', sampleManifests);

      const pending = approvalManager.getPendingApprovals();
      expect(pending).toHaveLength(3);

      const productionPending = approvalManager.getPendingApprovals('production');
      expect(productionPending).toHaveLength(2);

      const stagingPending = approvalManager.getPendingApprovals('staging');
      expect(stagingPending).toHaveLength(1);
    });

    it('should exclude approved/rejected from pending', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      // Approve
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'lead@example.com',
        'lead',
        true
      );

      const pending = approvalManager.getPendingApprovals();
      expect(pending).toHaveLength(0);
    });
  });

  describe('Role Authority', () => {
    it('should have correct authority order', () => {
      expect(ROLE_AUTHORITY.developer).toBeLessThan(ROLE_AUTHORITY.lead);
      expect(ROLE_AUTHORITY.lead).toBeLessThan(ROLE_AUTHORITY.security);
      expect(ROLE_AUTHORITY.security).toBeLessThan(ROLE_AUTHORITY.ops);
      expect(ROLE_AUTHORITY.ops).toBeLessThan(ROLE_AUTHORITY.admin);
    });

    it('should allow higher roles to approve lower-level gates', async () => {
      // Staging requires lead
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      // Admin can approve (higher than lead)
      const result = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'admin@example.com',
        'admin',
        true
      );

      expect(result.success).toBe(true);
      expect(result.approval?.status).toBe('approved');
    });
  });

  describe('Already Processed Approvals', () => {
    it('should not allow decisions on approved requests', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      // Approve
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'lead@example.com',
        'lead',
        true
      );

      // Try to add another decision
      const result = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'another-lead@example.com',
        'lead',
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('already approved');
    });

    it('should not allow decisions on rejected requests', async () => {
      const deployResult = await deploymentService.deploy(
        'wf-123',
        'task-456',
        'staging',
        sampleManifests
      );

      // Reject
      await approvalManager.submitDecision(
        deployResult.approvalId!,
        'lead@example.com',
        'lead',
        false
      );

      // Try to approve after rejection
      const result = await approvalManager.submitDecision(
        deployResult.approvalId!,
        'another-lead@example.com',
        'lead',
        true
      );

      expect(result.success).toBe(false);
      expect(result.error).toContain('already rejected');
    });
  });
});
