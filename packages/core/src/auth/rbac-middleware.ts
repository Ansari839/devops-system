/**
 * RBAC Middleware
 *
 * T140: Implements role-based access control middleware for API routes.
 */

import type { HumanRole } from '../types/index.js';
import { hasAuthority, ApprovalGateType } from '../types/approval.js';
import { getLogger } from '../logging/logger.js';

const logger = getLogger().child({ component: 'RBACMiddleware' });

/** RBAC configuration for an endpoint */
export interface RBACConfig {
  /** Minimum role required to access this endpoint */
  minRole?: HumanRole;
  /** Specific approval gate type required */
  gateType?: ApprovalGateType;
  /** Custom authorization function */
  customAuth?: (userRole: HumanRole, context: Record<string, unknown>) => boolean;
  /** Whether to allow anonymous access */
  allowAnonymous?: boolean;
}

/** Result of RBAC check */
export interface RBACResult {
  authorized: boolean;
  reason?: string;
  statusCode: number;
}

/** Role hierarchy for comparison */
const ROLE_HIERARCHY: Record<HumanRole, number> = {
  observer: 0,
  operator: 1,
  orchestrator_approver: 2,
  platform_owner: 3,
};

/**
 * Check if a role meets the minimum required role.
 */
export function meetsMinimumRole(userRole: HumanRole, minRole: HumanRole): boolean {
  return ROLE_HIERARCHY[userRole] >= ROLE_HIERARCHY[minRole];
}

/**
 * Get user role from request headers.
 * In a real implementation, this would verify authentication tokens.
 */
export function getUserRole(headers: Record<string, string | null>): HumanRole | null {
  const roleHeader = headers['x-user-role'];
  if (!roleHeader) return null;

  const validRoles: HumanRole[] = ['observer', 'operator', 'orchestrator_approver', 'platform_owner'];
  if (validRoles.includes(roleHeader as HumanRole)) {
    return roleHeader as HumanRole;
  }

  return null;
}

/**
 * Get user ID from request headers.
 */
export function getUserId(headers: Record<string, string | null>): string {
  return headers['x-user-id'] ?? 'anonymous';
}

/**
 * Check RBAC authorization.
 */
export function checkRBAC(
  userRole: HumanRole | null,
  config: RBACConfig,
  context?: Record<string, unknown>
): RBACResult {
  // Allow anonymous access if configured
  if (config.allowAnonymous) {
    return { authorized: true, statusCode: 200 };
  }

  // No role provided
  if (!userRole) {
    return {
      authorized: false,
      reason: 'Authentication required',
      statusCode: 401,
    };
  }

  // Check custom authorization first
  if (config.customAuth && context) {
    if (!config.customAuth(userRole, context)) {
      logger.warn({ userRole, context }, 'Custom authorization check failed');
      return {
        authorized: false,
        reason: 'Access denied by custom authorization',
        statusCode: 403,
      };
    }
  }

  // Check gate type authority
  if (config.gateType) {
    if (!hasAuthority(userRole, config.gateType)) {
      logger.warn({ userRole, gateType: config.gateType }, 'Insufficient authority for gate');
      return {
        authorized: false,
        reason: `Role '${userRole}' does not have authority for '${config.gateType}'`,
        statusCode: 403,
      };
    }
  }

  // Check minimum role
  if (config.minRole) {
    if (!meetsMinimumRole(userRole, config.minRole)) {
      logger.warn({ userRole, minRole: config.minRole }, 'Role does not meet minimum');
      return {
        authorized: false,
        reason: `Role '${userRole}' does not meet minimum required role '${config.minRole}'`,
        statusCode: 403,
      };
    }
  }

  // Authorization passed
  logger.debug({ userRole }, 'RBAC authorization granted');
  return { authorized: true, statusCode: 200 };
}

/**
 * Create an RBAC middleware wrapper.
 * This is designed to work with Next.js API routes.
 */
export function createRBACMiddleware(config: RBACConfig) {
  return (headers: Record<string, string | null>, context?: Record<string, unknown>): RBACResult => {
    const userRole = getUserRole(headers);
    return checkRBAC(userRole, config, context);
  };
}

/** Predefined RBAC configurations for common endpoints */
export const RBAC_PRESETS = {
  /** Read-only access - any authenticated user */
  readOnly: {
    minRole: 'observer' as HumanRole,
  },
  /** Operator access - operators and above */
  operator: {
    minRole: 'operator' as HumanRole,
  },
  /** Approver access - orchestrator approvers and above */
  approver: {
    minRole: 'orchestrator_approver' as HumanRole,
  },
  /** Admin access - platform owners only */
  admin: {
    minRole: 'platform_owner' as HumanRole,
  },
  /** Production deployment - requires production_deploy authority */
  productionDeploy: {
    gateType: 'production_deploy' as ApprovalGateType,
  },
  /** Workflow resume - requires workflow_resume authority */
  workflowResume: {
    gateType: 'workflow_resume' as ApprovalGateType,
  },
  /** Secrets rotation - requires secrets_rotation authority */
  secretsRotation: {
    gateType: 'secrets_rotation' as ApprovalGateType,
  },
  /** Public - no authentication required */
  public: {
    allowAnonymous: true,
  },
} as const;

/**
 * Endpoint security configurations by path pattern.
 */
export const ENDPOINT_SECURITY: Record<string, RBACConfig> = {
  // Workflows - read requires observer, write requires operator
  'GET /api/workflows': RBAC_PRESETS.readOnly,
  'POST /api/workflows': RBAC_PRESETS.operator,
  'GET /api/workflows/:id': RBAC_PRESETS.readOnly,
  'POST /api/workflows/:id/start': RBAC_PRESETS.operator,
  'POST /api/workflows/:id/pause': RBAC_PRESETS.operator,
  'POST /api/workflows/:id/resume': RBAC_PRESETS.workflowResume,
  'POST /api/workflows/:id/abort': RBAC_PRESETS.approver,

  // Approvals - read requires observer, decision requires approver
  'GET /api/approvals': RBAC_PRESETS.readOnly,
  'POST /api/approvals/:id/decide': RBAC_PRESETS.approver,

  // Agents - read only
  'GET /api/agents': RBAC_PRESETS.readOnly,

  // Audit - read requires observer
  'GET /api/audit/workflows/:id': RBAC_PRESETS.readOnly,
  'POST /api/audit/reports': RBAC_PRESETS.operator,

  // State stream - public for real-time updates
  'GET /api/state/stream': RBAC_PRESETS.public,
};

/**
 * Get RBAC config for an endpoint.
 */
export function getRBACConfig(method: string, path: string): RBACConfig {
  // Direct match first
  const directKey = `${method} ${path}`;
  if (ENDPOINT_SECURITY[directKey]) {
    return ENDPOINT_SECURITY[directKey];
  }

  // Pattern matching for dynamic routes
  for (const [pattern, config] of Object.entries(ENDPOINT_SECURITY)) {
    const [patternMethod, patternPath] = pattern.split(' ', 2);
    if (patternMethod !== method) continue;

    // Convert pattern to regex
    const regexPattern = patternPath
      .replace(/:[a-zA-Z]+/g, '[^/]+')
      .replace(/\//g, '\\/');

    const regex = new RegExp(`^${regexPattern}$`);
    if (regex.test(path)) {
      return config;
    }
  }

  // Default: require operator role
  return RBAC_PRESETS.operator;
}
