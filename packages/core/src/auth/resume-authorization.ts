/**
 * Resume Authorization
 *
 * T063: Implements authorization checks for resuming workflows.
 */

import type { HumanRole, Workflow, Environment } from '../types/index.js';
import { hasAuthority } from '../types/approval.js';
import { getLogger } from '../logging/logger.js';

const logger = getLogger().child({ component: 'ResumeAuthorization' });

/** Authorization check result */
export interface AuthorizationResult {
  authorized: boolean;
  reason?: string;
  requiredRole?: HumanRole;
}

/** Roles that can resume workflows by environment */
const RESUME_ROLES_BY_ENVIRONMENT: Record<Environment, HumanRole[]> = {
  sandbox: ['observer', 'operator', 'orchestrator_approver', 'platform_owner'],
  staging: ['operator', 'orchestrator_approver', 'platform_owner'],
  production: ['orchestrator_approver', 'platform_owner'],
};

/** Minimum role required for each environment */
const MIN_RESUME_ROLE: Record<Environment, HumanRole> = {
  sandbox: 'observer',
  staging: 'operator',
  production: 'orchestrator_approver',
};

/**
 * Check if a user can resume a workflow.
 */
export function canResumeWorkflow(
  userRole: HumanRole,
  workflow: Workflow
): AuthorizationResult {
  // Workflow must be in paused state
  if (workflow.status !== 'paused') {
    return {
      authorized: false,
      reason: `Cannot resume workflow in '${workflow.status}' state`,
    };
  }

  // Check if error is recoverable (if there is an error)
  if (workflow.error && !workflow.error.recoverable) {
    return {
      authorized: false,
      reason: 'Workflow has a non-recoverable error',
    };
  }

  // Check role based on environment
  const environment = workflow.environment;
  const allowedRoles = RESUME_ROLES_BY_ENVIRONMENT[environment];
  const requiredRole = MIN_RESUME_ROLE[environment];

  if (!allowedRoles.includes(userRole)) {
    return {
      authorized: false,
      reason: `Role '${userRole}' cannot resume workflows in '${environment}' environment`,
      requiredRole,
    };
  }

  logger.info(
    { workflowId: workflow.id, userRole, environment },
    'Resume authorization granted'
  );

  return { authorized: true };
}

/**
 * Check if a user can abort a workflow.
 */
export function canAbortWorkflow(
  userRole: HumanRole,
  workflow: Workflow
): AuthorizationResult {
  // Cannot abort terminal states
  if (['completed', 'failed', 'aborted'].includes(workflow.status)) {
    return {
      authorized: false,
      reason: `Cannot abort workflow in terminal '${workflow.status}' state`,
    };
  }

  // For production, only platform_owner and orchestrator_approver can abort
  if (workflow.environment === 'production') {
    if (!['platform_owner', 'orchestrator_approver'].includes(userRole)) {
      return {
        authorized: false,
        reason: 'Only platform owner or orchestrator approver can abort production workflows',
        requiredRole: 'orchestrator_approver',
      };
    }
  }

  // For staging, operator and above can abort
  if (workflow.environment === 'staging') {
    if (!['platform_owner', 'orchestrator_approver', 'operator'].includes(userRole)) {
      return {
        authorized: false,
        reason: 'Operator role or higher required to abort staging workflows',
        requiredRole: 'operator',
      };
    }
  }

  // Sandbox allows anyone
  return { authorized: true };
}

/**
 * Check authorization using the approval gate system.
 */
export function checkResumeAuthorization(
  userRole: HumanRole,
  workflow: Workflow
): AuthorizationResult {
  // Use the existing hasAuthority function for workflow_resume gate
  if (hasAuthority(userRole, 'workflow_resume')) {
    return { authorized: true };
  }

  return {
    authorized: false,
    reason: `Role '${userRole}' does not have authority for workflow resume`,
    requiredRole: 'operator',
  };
}

/**
 * Get the minimum role required to resume a workflow.
 */
export function getMinimumResumeRole(environment: Environment): HumanRole {
  return MIN_RESUME_ROLE[environment];
}

/**
 * Get all roles that can resume workflows in an environment.
 */
export function getResumeRoles(environment: Environment): HumanRole[] {
  return [...RESUME_ROLES_BY_ENVIRONMENT[environment]];
}
