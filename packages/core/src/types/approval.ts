/**
 * Approval type definitions for the DevOps orchestration system.
 * Based on data-model.md specifications.
 */

/** Types of approval gates */
export type ApprovalGateType =
  | 'production_deploy'
  | 'infrastructure_destroy'
  | 'secrets_rotation'
  | 'database_migration'
  | 'pr_merge'
  | 'workflow_resume';

/** Human roles with different permission levels */
export type HumanRole = 'platform_owner' | 'orchestrator_approver' | 'operator' | 'observer';

/** Approval request status */
export type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';

/** Decision made on an approval request */
export type ApprovalDecision = 'approve' | 'reject';

/**
 * A human decision at a workflow gate.
 */
export interface Approval {
  /** Unique approval identifier (UUID v4) */
  id: string;

  /** Reference to parent workflow */
  workflowId: string;

  /** Reference to task requiring approval */
  taskId: string;

  /** Type of approval gate */
  gateType: ApprovalGateType;

  /** Minimum role required to approve */
  requiredRole: HumanRole;

  /** Current approval status */
  status: ApprovalStatus;

  /** ISO 8601 timestamp when approval was requested */
  requestedAt: string;

  /** User ID who made the decision (null if pending) */
  decidedBy: string | null;

  /** ISO 8601 timestamp of decision (null if pending) */
  decidedAt: string | null;

  /** Decision made */
  decision: ApprovalDecision | null;

  /** Optional comments/justification */
  comments: string | null;

  /** Timeout in seconds (0 = no timeout) */
  timeoutSeconds: number;

  /** Whether escalation notification was sent */
  escalated: boolean;
}

/**
 * Role authority levels for approval gates.
 * Higher number = higher authority.
 */
export const ROLE_AUTHORITY: Record<HumanRole, number> = {
  platform_owner: 4,
  orchestrator_approver: 3,
  operator: 2,
  observer: 1,
};

/**
 * Minimum role required for each gate type.
 */
export const GATE_REQUIRED_ROLE: Record<ApprovalGateType, HumanRole> = {
  production_deploy: 'orchestrator_approver',
  infrastructure_destroy: 'platform_owner',
  secrets_rotation: 'platform_owner',
  database_migration: 'orchestrator_approver',
  pr_merge: 'operator',
  workflow_resume: 'operator',
};

/**
 * Check if a role has sufficient authority for a gate type.
 */
export function hasAuthority(role: HumanRole, gateType: ApprovalGateType): boolean {
  const requiredRole = GATE_REQUIRED_ROLE[gateType];
  return ROLE_AUTHORITY[role] >= ROLE_AUTHORITY[requiredRole];
}
