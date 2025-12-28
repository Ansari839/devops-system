/**
 * Contract Test: Deployer Agent Report
 *
 * T101: Validates kubectl_apply and terraform_apply task reports against schema.
 */

import { describe, it, expect } from 'vitest';

/** Report status types */
type ReportStatus = 'success' | 'failure' | 'partial' | 'skipped';

/** Agent types */
type AgentType = 'orchestrator' | 'builder' | 'deployer' | 'validator' | 'monitor' | 'auditor' | 'notifier';

/** Report error */
interface ReportError {
  code: string;
  message: string;
  stack?: string;
  recoverable: boolean;
}

/** Report metrics */
interface ReportMetrics {
  cpuPercent?: number;
  memoryMb?: number;
  networkBytes?: number;
}

/** Deployment resource status */
interface ResourceStatus {
  kind: string;
  name: string;
  namespace?: string;
  status: 'created' | 'updated' | 'unchanged' | 'deleted' | 'failed';
  message?: string;
}

/** Rollout status */
interface RolloutStatus {
  replicas: number;
  readyReplicas: number;
  updatedReplicas: number;
  availableReplicas: number;
}

/** Deploy-specific outputs */
interface DeployOutputs {
  /** Target environment */
  environment?: string;
  /** Target namespace */
  namespace?: string;
  /** Deployed resources */
  resources?: ResourceStatus[];
  /** Rollout status for deployments */
  rolloutStatus?: RolloutStatus;
  /** Deployment revision */
  revision?: number;
  /** Previous revision (for rollback reference) */
  previousRevision?: number;
  /** Deployment endpoint URL */
  endpointUrl?: string;
  /** Health check status */
  healthCheckPassed?: boolean;
  /** Terraform outputs (for terraform_apply) */
  terraformOutputs?: Record<string, unknown>;
  /** Plan summary (for terraform_apply) */
  planSummary?: {
    add: number;
    change: number;
    destroy: number;
  };
}

/** Full report structure */
interface DeployReport {
  taskId: string;
  agent: AgentType;
  status: ReportStatus;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  inputs: Record<string, unknown>;
  outputs: DeployOutputs;
  errors: ReportError[];
  metrics: ReportMetrics;
  schemaVersion: string;
}

/** UUID v4 validation regex */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validate deployer report structure.
 */
function validateDeployerReport(report: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (typeof report !== 'object' || report === null) {
    return { valid: false, errors: ['Report must be an object'] };
  }

  const r = report as Record<string, unknown>;

  // Required: taskId (UUID v4)
  if (typeof r.taskId !== 'string') {
    errors.push('taskId must be a string');
  } else if (!UUID_REGEX.test(r.taskId)) {
    errors.push('taskId must be a valid UUID v4');
  }

  // Required: agent (must be 'deployer')
  if (r.agent !== 'deployer') {
    errors.push('agent must be "deployer" for deploy reports');
  }

  // Required: status
  const validStatuses: ReportStatus[] = ['success', 'failure', 'partial', 'skipped'];
  if (!validStatuses.includes(r.status as ReportStatus)) {
    errors.push(`status must be one of: ${validStatuses.join(', ')}`);
  }

  // Required: timestamps (ISO 8601)
  if (typeof r.startedAt !== 'string') {
    errors.push('startedAt must be a string');
  } else if (isNaN(Date.parse(r.startedAt))) {
    errors.push('startedAt must be a valid ISO 8601 date-time');
  }

  if (typeof r.completedAt !== 'string') {
    errors.push('completedAt must be a string');
  } else if (isNaN(Date.parse(r.completedAt))) {
    errors.push('completedAt must be a valid ISO 8601 date-time');
  }

  // Required: durationMs (non-negative integer)
  if (typeof r.durationMs !== 'number') {
    errors.push('durationMs must be a number');
  } else if (r.durationMs < 0 || !Number.isInteger(r.durationMs)) {
    errors.push('durationMs must be a non-negative integer');
  }

  // Required: inputs (object)
  if (typeof r.inputs !== 'object' || r.inputs === null) {
    errors.push('inputs must be an object');
  }

  // Required: outputs (object)
  if (typeof r.outputs !== 'object' || r.outputs === null) {
    errors.push('outputs must be an object');
  } else {
    const outputs = r.outputs as DeployOutputs;
    validateDeployOutputs(outputs, errors);
  }

  // Required: errors (array)
  if (!Array.isArray(r.errors)) {
    errors.push('errors must be an array');
  } else {
    (r.errors as unknown[]).forEach((error, index) => {
      const errorErrors = validateReportError(error, index);
      errors.push(...errorErrors);
    });
  }

  // Required: metrics (object)
  if (typeof r.metrics !== 'object' || r.metrics === null) {
    errors.push('metrics must be an object');
  } else {
    const metrics = r.metrics as ReportMetrics;
    if (metrics.cpuPercent !== undefined && (typeof metrics.cpuPercent !== 'number' || metrics.cpuPercent < 0 || metrics.cpuPercent > 100)) {
      errors.push('metrics.cpuPercent must be a number between 0 and 100');
    }
    if (metrics.memoryMb !== undefined && (typeof metrics.memoryMb !== 'number' || metrics.memoryMb < 0)) {
      errors.push('metrics.memoryMb must be a non-negative number');
    }
  }

  // Required: schemaVersion
  if (typeof r.schemaVersion !== 'string') {
    errors.push('schemaVersion must be a string');
  }

  // Logical validations
  if (r.status === 'failure' && Array.isArray(r.errors) && r.errors.length === 0) {
    errors.push('failure status requires at least one error');
  }

  // Partial success should have at least one resource status
  if (r.status === 'partial' && typeof r.outputs === 'object' && r.outputs !== null) {
    const outputs = r.outputs as DeployOutputs;
    if (!outputs.resources || outputs.resources.length === 0) {
      errors.push('partial status should include resources in outputs');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate deploy-specific output fields.
 */
function validateDeployOutputs(outputs: DeployOutputs, errors: string[]): void {
  // Validate environment
  if (outputs.environment !== undefined && typeof outputs.environment !== 'string') {
    errors.push('outputs.environment must be a string if provided');
  }

  // Validate namespace
  if (outputs.namespace !== undefined && typeof outputs.namespace !== 'string') {
    errors.push('outputs.namespace must be a string if provided');
  }

  // Validate resources array
  if (outputs.resources !== undefined) {
    if (!Array.isArray(outputs.resources)) {
      errors.push('outputs.resources must be an array if provided');
    } else {
      outputs.resources.forEach((resource, index) => {
        validateResourceStatus(resource, index, errors);
      });
    }
  }

  // Validate rolloutStatus
  if (outputs.rolloutStatus !== undefined) {
    validateRolloutStatus(outputs.rolloutStatus, errors);
  }

  // Validate revision
  if (outputs.revision !== undefined) {
    if (typeof outputs.revision !== 'number' || !Number.isInteger(outputs.revision) || outputs.revision < 1) {
      errors.push('outputs.revision must be a positive integer');
    }
  }

  // Validate previousRevision
  if (outputs.previousRevision !== undefined) {
    if (typeof outputs.previousRevision !== 'number' || !Number.isInteger(outputs.previousRevision) || outputs.previousRevision < 1) {
      errors.push('outputs.previousRevision must be a positive integer');
    }
  }

  // Validate endpointUrl
  if (outputs.endpointUrl !== undefined && typeof outputs.endpointUrl !== 'string') {
    errors.push('outputs.endpointUrl must be a string if provided');
  }

  // Validate healthCheckPassed
  if (outputs.healthCheckPassed !== undefined && typeof outputs.healthCheckPassed !== 'boolean') {
    errors.push('outputs.healthCheckPassed must be a boolean if provided');
  }

  // Validate planSummary
  if (outputs.planSummary !== undefined) {
    validatePlanSummary(outputs.planSummary, errors);
  }
}

/**
 * Validate resource status entry.
 */
function validateResourceStatus(resource: unknown, index: number, errors: string[]): void {
  const prefix = `outputs.resources[${index}]`;

  if (typeof resource !== 'object' || resource === null) {
    errors.push(`${prefix} must be an object`);
    return;
  }

  const r = resource as Record<string, unknown>;

  if (typeof r.kind !== 'string') {
    errors.push(`${prefix}.kind must be a string`);
  }

  if (typeof r.name !== 'string') {
    errors.push(`${prefix}.name must be a string`);
  }

  if (r.namespace !== undefined && typeof r.namespace !== 'string') {
    errors.push(`${prefix}.namespace must be a string if provided`);
  }

  const validResourceStatuses = ['created', 'updated', 'unchanged', 'deleted', 'failed'];
  if (!validResourceStatuses.includes(r.status as string)) {
    errors.push(`${prefix}.status must be one of: ${validResourceStatuses.join(', ')}`);
  }

  if (r.message !== undefined && typeof r.message !== 'string') {
    errors.push(`${prefix}.message must be a string if provided`);
  }
}

/**
 * Validate rollout status.
 */
function validateRolloutStatus(rollout: unknown, errors: string[]): void {
  if (typeof rollout !== 'object' || rollout === null) {
    errors.push('outputs.rolloutStatus must be an object');
    return;
  }

  const r = rollout as Record<string, unknown>;

  const requiredFields = ['replicas', 'readyReplicas', 'updatedReplicas', 'availableReplicas'];
  for (const field of requiredFields) {
    if (typeof r[field] !== 'number' || !Number.isInteger(r[field]) || (r[field] as number) < 0) {
      errors.push(`outputs.rolloutStatus.${field} must be a non-negative integer`);
    }
  }
}

/**
 * Validate Terraform plan summary.
 */
function validatePlanSummary(summary: unknown, errors: string[]): void {
  if (typeof summary !== 'object' || summary === null) {
    errors.push('outputs.planSummary must be an object');
    return;
  }

  const s = summary as Record<string, unknown>;

  for (const field of ['add', 'change', 'destroy']) {
    if (typeof s[field] !== 'number' || !Number.isInteger(s[field]) || (s[field] as number) < 0) {
      errors.push(`outputs.planSummary.${field} must be a non-negative integer`);
    }
  }
}

/**
 * Validate a report error entry.
 */
function validateReportError(error: unknown, index: number): string[] {
  const errors: string[] = [];
  const prefix = `errors[${index}]`;

  if (typeof error !== 'object' || error === null) {
    return [`${prefix} must be an object`];
  }

  const e = error as Record<string, unknown>;

  if (typeof e.code !== 'string') {
    errors.push(`${prefix}.code must be a string`);
  }

  if (typeof e.message !== 'string') {
    errors.push(`${prefix}.message must be a string`);
  }

  if (e.stack !== undefined && typeof e.stack !== 'string') {
    errors.push(`${prefix}.stack must be a string if provided`);
  }

  if (typeof e.recoverable !== 'boolean') {
    errors.push(`${prefix}.recoverable must be a boolean`);
  }

  return errors;
}

describe('Deployer Report Contract Tests (T101)', () => {
  const validTaskId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

  describe('Successful kubectl_apply Report', () => {
    it('should accept valid successful deployment report', () => {
      const report: DeployReport = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {
          manifests: ['deployment.yaml', 'service.yaml'],
          namespace: 'production',
          dryRun: false,
        },
        outputs: {
          environment: 'production',
          namespace: 'production',
          resources: [
            {
              kind: 'Deployment',
              name: 'myapp',
              namespace: 'production',
              status: 'updated',
              message: 'deployment.apps/myapp configured',
            },
            {
              kind: 'Service',
              name: 'myapp-svc',
              namespace: 'production',
              status: 'unchanged',
              message: 'service/myapp-svc unchanged',
            },
          ],
          rolloutStatus: {
            replicas: 3,
            readyReplicas: 3,
            updatedReplicas: 3,
            availableReplicas: 3,
          },
          revision: 5,
          previousRevision: 4,
          endpointUrl: 'https://myapp.example.com',
          healthCheckPassed: true,
        },
        errors: [],
        metrics: {
          cpuPercent: 25.5,
          memoryMb: 512,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept minimal successful deployment report', () => {
      const report: DeployReport = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {},
        outputs: {
          environment: 'staging',
          namespace: 'default',
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(true);
    });
  });

  describe('Failed Deployment Report', () => {
    it('should accept valid failed deployment report', () => {
      const report: DeployReport = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'failure',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:01:00.000Z',
        durationMs: 60000,
        inputs: {
          manifests: ['deployment.yaml'],
          namespace: 'production',
        },
        outputs: {
          environment: 'production',
          namespace: 'production',
          resources: [
            {
              kind: 'Deployment',
              name: 'myapp',
              namespace: 'production',
              status: 'failed',
              message: 'Error: ImagePullBackOff',
            },
          ],
        },
        errors: [
          {
            code: 'DEPLOY_FAILED',
            message: 'Deployment failed: ImagePullBackOff for container myapp',
            stack: 'Error: ImagePullBackOff\n    at KubernetesClient.apply',
            recoverable: true,
          },
        ],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(true);
    });

    it('should reject failed report without errors', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'failure',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:01:00.000Z',
        durationMs: 60000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('failure status requires at least one error');
    });
  });

  describe('Partial Deployment Report', () => {
    it('should accept valid partial deployment report', () => {
      const report: DeployReport = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'partial',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:03:00.000Z',
        durationMs: 180000,
        inputs: {
          manifests: ['deployment.yaml', 'service.yaml', 'configmap.yaml'],
          namespace: 'production',
        },
        outputs: {
          environment: 'production',
          namespace: 'production',
          resources: [
            {
              kind: 'ConfigMap',
              name: 'myapp-config',
              namespace: 'production',
              status: 'created',
            },
            {
              kind: 'Service',
              name: 'myapp-svc',
              namespace: 'production',
              status: 'created',
            },
            {
              kind: 'Deployment',
              name: 'myapp',
              namespace: 'production',
              status: 'failed',
              message: 'Error: Resource quota exceeded',
            },
          ],
          healthCheckPassed: false,
        },
        errors: [
          {
            code: 'RESOURCE_QUOTA_EXCEEDED',
            message: 'Deployment failed: Resource quota exceeded for namespace production',
            recoverable: true,
          },
        ],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(true);
    });

    it('should reject partial report without resources', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'partial',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:03:00.000Z',
        durationMs: 180000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('partial status should include resources in outputs');
    });
  });

  describe('Terraform Apply Report', () => {
    it('should accept valid terraform_apply report', () => {
      const report: DeployReport = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:10:00.000Z',
        durationMs: 600000,
        inputs: {
          workingDir: './terraform/production',
          varFile: 'production.tfvars',
          autoApprove: true,
        },
        outputs: {
          environment: 'production',
          planSummary: {
            add: 5,
            change: 2,
            destroy: 1,
          },
          terraformOutputs: {
            cluster_endpoint: 'https://eks.example.com',
            load_balancer_dns: 'elb-123.us-east-1.elb.amazonaws.com',
          },
        },
        errors: [],
        metrics: {
          cpuPercent: 45.0,
          memoryMb: 1024,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(true);
    });

    it('should reject invalid plan summary', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:10:00.000Z',
        durationMs: 600000,
        inputs: {},
        outputs: {
          planSummary: {
            add: -1,
            change: 2,
            destroy: 1,
          },
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('outputs.planSummary.add must be a non-negative integer');
    });
  });

  describe('Required Fields Validation', () => {
    it('should reject report without taskId', () => {
      const report = {
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('taskId must be a string');
    });

    it('should reject report with wrong agent type', () => {
      const report = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('agent must be "deployer" for deploy reports');
    });
  });

  describe('Resource Status Validation', () => {
    it('should reject invalid resource status', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {},
        outputs: {
          resources: [
            {
              kind: 'Deployment',
              name: 'myapp',
              status: 'invalid-status',
            },
          ],
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('status must be one of'))).toBe(true);
    });

    it('should reject missing resource kind', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {},
        outputs: {
          resources: [
            {
              name: 'myapp',
              status: 'created',
            },
          ],
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('outputs.resources[0].kind must be a string');
    });
  });

  describe('Rollout Status Validation', () => {
    it('should reject invalid rollout status', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:02:00.000Z',
        durationMs: 120000,
        inputs: {},
        outputs: {
          rolloutStatus: {
            replicas: -1,
            readyReplicas: 3,
            updatedReplicas: 3,
            availableReplicas: 3,
          },
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('outputs.rolloutStatus.replicas must be a non-negative integer');
    });
  });

  describe('Rollback Report', () => {
    it('should accept valid rollback report', () => {
      const report: DeployReport = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T11:00:00.000Z',
        completedAt: '2025-12-25T11:01:00.000Z',
        durationMs: 60000,
        inputs: {
          action: 'rollback',
          deploymentName: 'myapp',
          targetRevision: 4,
        },
        outputs: {
          environment: 'production',
          namespace: 'production',
          revision: 4,
          previousRevision: 5,
          resources: [
            {
              kind: 'Deployment',
              name: 'myapp',
              namespace: 'production',
              status: 'updated',
              message: 'deployment.apps/myapp rolled back to revision 4',
            },
          ],
          rolloutStatus: {
            replicas: 3,
            readyReplicas: 3,
            updatedReplicas: 3,
            availableReplicas: 3,
          },
          healthCheckPassed: true,
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateDeployerReport(report);
      expect(result.valid).toBe(true);
    });
  });
});
