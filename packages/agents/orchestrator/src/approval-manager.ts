/**
 * Approval Manager
 *
 * Handles approval gate creation, checking, and decision processing.
 */

import { randomUUID } from 'crypto';
import type {
  Approval,
  ApprovalGateType,
  ApprovalStatus,
  ApprovalDecision,
  HumanRole,
  Task,
  Environment,
} from '@devops/core';
import { GATE_REQUIRED_ROLE, hasAuthority } from '@devops/core';
import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'ApprovalManager' });

/** Approval request options */
export interface ApprovalRequestOptions {
  workflowId: string;
  taskId: string;
  gateType: ApprovalGateType;
  requiredRole?: HumanRole;
  timeoutSeconds?: number;
  context?: Record<string, unknown>;
}

/** Approval decision options */
export interface ApprovalDecisionOptions {
  approvalId: string;
  decision: ApprovalDecision;
  decidedBy: string;
  comments?: string;
}

/** Default timeout in seconds (1 hour) */
const DEFAULT_TIMEOUT_SECONDS = 3600;

/** Gate types that require approval by environment */
const ENVIRONMENT_GATES: Record<Environment, ApprovalGateType[]> = {
  sandbox: [],
  staging: [],
  production: ['production_deploy'],
};

/**
 * Manages approval gates for workflow execution.
 */
export class ApprovalManager {
  private approvals: Map<string, Approval> = new Map();
  private pendingByWorkflow: Map<string, Set<string>> = new Map();

  /**
   * Create a new approval request.
   */
  createApprovalRequest(options: ApprovalRequestOptions): Approval {
    const { workflowId, taskId, gateType, timeoutSeconds } = options;

    const requiredRole = options.requiredRole ?? GATE_REQUIRED_ROLE[gateType];

    const approval: Approval = {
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
      timeoutSeconds: timeoutSeconds ?? DEFAULT_TIMEOUT_SECONDS,
      escalated: false,
    };

    // Store approval
    this.approvals.set(approval.id, approval);

    // Track by workflow
    if (!this.pendingByWorkflow.has(workflowId)) {
      this.pendingByWorkflow.set(workflowId, new Set());
    }
    this.pendingByWorkflow.get(workflowId)!.add(approval.id);

    logger.info(
      { approvalId: approval.id, workflowId, taskId, gateType, requiredRole },
      'Approval request created'
    );

    return approval;
  }

  /**
   * Process an approval decision.
   */
  processDecision(options: ApprovalDecisionOptions): {
    success: boolean;
    approval?: Approval;
    error?: string;
  } {
    const { approvalId, decision, decidedBy, comments } = options;

    const approval = this.approvals.get(approvalId);
    if (!approval) {
      return { success: false, error: 'Approval not found' };
    }

    if (approval.status !== 'pending') {
      return { success: false, error: `Approval already ${approval.status}` };
    }

    // Update approval
    approval.status = decision === 'approve' ? 'approved' : 'rejected';
    approval.decision = decision;
    approval.decidedBy = decidedBy;
    approval.decidedAt = new Date().toISOString();
    approval.comments = comments ?? null;

    // Remove from pending
    const pending = this.pendingByWorkflow.get(approval.workflowId);
    if (pending) {
      pending.delete(approvalId);
      if (pending.size === 0) {
        this.pendingByWorkflow.delete(approval.workflowId);
      }
    }

    logger.info(
      { approvalId, decision, decidedBy },
      'Approval decision processed'
    );

    return { success: true, approval };
  }

  /**
   * Check if a user can approve a request.
   */
  canApprove(approvalId: string, userRole: HumanRole): boolean {
    const approval = this.approvals.get(approvalId);
    if (!approval) return false;

    return hasAuthority(userRole, approval.gateType);
  }

  /**
   * Get an approval by ID.
   */
  getApproval(approvalId: string): Approval | undefined {
    return this.approvals.get(approvalId);
  }

  /**
   * Get all pending approvals.
   */
  getPendingApprovals(): Approval[] {
    return Array.from(this.approvals.values()).filter((a) => a.status === 'pending');
  }

  /**
   * Get pending approvals for a workflow.
   */
  getPendingForWorkflow(workflowId: string): Approval[] {
    const pending = this.pendingByWorkflow.get(workflowId);
    if (!pending) return [];

    return Array.from(pending)
      .map((id) => this.approvals.get(id))
      .filter((a): a is Approval => a !== undefined && a.status === 'pending');
  }

  /**
   * Get pending approvals for a specific role.
   */
  getPendingForRole(role: HumanRole): Approval[] {
    return this.getPendingApprovals().filter((a) => hasAuthority(role, a.gateType));
  }

  /**
   * Check and expire timed-out approvals.
   */
  checkTimeouts(): Approval[] {
    const now = Date.now();
    const expired: Approval[] = [];

    for (const approval of this.approvals.values()) {
      if (approval.status !== 'pending') continue;

      const requestedAt = new Date(approval.requestedAt).getTime();
      const expiresAt = requestedAt + approval.timeoutSeconds * 1000;

      if (now >= expiresAt) {
        approval.status = 'expired';
        expired.push(approval);

        // Remove from pending
        const pending = this.pendingByWorkflow.get(approval.workflowId);
        if (pending) {
          pending.delete(approval.id);
        }

        logger.warn({ approvalId: approval.id }, 'Approval expired');
      }
    }

    return expired;
  }

  /**
   * Mark an approval as escalated.
   */
  escalate(approvalId: string): boolean {
    const approval = this.approvals.get(approvalId);
    if (!approval || approval.status !== 'pending') {
      return false;
    }

    approval.escalated = true;
    logger.info({ approvalId }, 'Approval escalated');
    return true;
  }

  /**
   * Check if a task requires approval based on its configuration.
   */
  taskRequiresApproval(task: Task, environment: Environment): boolean {
    // Check explicit task configuration
    if (task.requiresApproval) {
      return true;
    }

    // Check environment-based gates
    const envGates = ENVIRONMENT_GATES[environment];
    if (envGates.length === 0) {
      return false;
    }

    // Deployer tasks in production require approval
    if (task.agent === 'deployer' && environment === 'production') {
      return true;
    }

    return false;
  }

  /**
   * Determine the gate type for a task.
   */
  getGateTypeForTask(task: Task, environment: Environment): ApprovalGateType {
    if (environment === 'production') {
      if (task.type === 'kubectl_apply' || task.type === 'terraform_apply') {
        return 'production_deploy';
      }
      if (task.type === 'rollback') {
        return 'production_deploy';
      }
    }

    if (task.type === 'terraform_apply') {
      return 'infrastructure_destroy'; // Assume destructive until analyzed
    }

    return 'workflow_resume'; // Default gate type
  }

  /**
   * Load approvals from state.
   */
  loadApprovals(approvals: Record<string, Approval>): void {
    this.approvals.clear();
    this.pendingByWorkflow.clear();

    for (const [id, approval] of Object.entries(approvals)) {
      this.approvals.set(id, approval);

      if (approval.status === 'pending') {
        if (!this.pendingByWorkflow.has(approval.workflowId)) {
          this.pendingByWorkflow.set(approval.workflowId, new Set());
        }
        this.pendingByWorkflow.get(approval.workflowId)!.add(id);
      }
    }
  }

  /**
   * Export all approvals.
   */
  exportApprovals(): Record<string, Approval> {
    const result: Record<string, Approval> = {};
    for (const [id, approval] of this.approvals) {
      result[id] = approval;
    }
    return result;
  }
}
