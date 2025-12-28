/**
 * Authorization Module
 */

export {
  canResumeWorkflow,
  canAbortWorkflow,
  checkResumeAuthorization,
  getMinimumResumeRole,
  getResumeRoles,
  type AuthorizationResult,
} from './resume-authorization.js';

export {
  checkRBAC,
  createRBACMiddleware,
  getUserRole,
  getUserId,
  meetsMinimumRole,
  getRBACConfig,
  RBAC_PRESETS,
  ENDPOINT_SECURITY,
  type RBACConfig,
  type RBACResult,
} from './rbac-middleware.js';
