/**
 * Contract Test: Builder Agent Report
 *
 * T091: Validates build_image task report against schema.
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

/** Build-specific outputs */
interface BuildOutputs {
  /** Built image name with tag */
  imageName?: string;
  /** Image digest (sha256) */
  imageDigest?: string;
  /** Image size in bytes */
  imageSizeBytes?: number;
  /** Build layers info */
  layers?: number;
  /** Build cache hits */
  cacheHits?: number;
  /** Registry URL if pushed */
  registryUrl?: string;
  /** Build logs (truncated) */
  buildLogs?: string;
}

/** Full report structure */
interface BuildReport {
  taskId: string;
  agent: AgentType;
  status: ReportStatus;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  inputs: Record<string, unknown>;
  outputs: BuildOutputs;
  errors: ReportError[];
  metrics: ReportMetrics;
  schemaVersion: string;
}

/** UUID v4 validation regex */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** SHA256 digest regex */
const SHA256_REGEX = /^sha256:[a-f0-9]{64}$/i;

/**
 * Validate builder report structure.
 */
function validateBuilderReport(report: unknown): { valid: boolean; errors: string[] } {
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

  // Required: agent (must be 'builder')
  if (r.agent !== 'builder') {
    errors.push('agent must be "builder" for build reports');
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
    const outputs = r.outputs as BuildOutputs;

    // Validate build-specific output fields if present
    if (outputs.imageName !== undefined && typeof outputs.imageName !== 'string') {
      errors.push('outputs.imageName must be a string if provided');
    }

    if (outputs.imageDigest !== undefined) {
      if (typeof outputs.imageDigest !== 'string') {
        errors.push('outputs.imageDigest must be a string if provided');
      } else if (!SHA256_REGEX.test(outputs.imageDigest)) {
        errors.push('outputs.imageDigest must be a valid sha256 digest');
      }
    }

    if (outputs.imageSizeBytes !== undefined) {
      if (typeof outputs.imageSizeBytes !== 'number' || outputs.imageSizeBytes < 0) {
        errors.push('outputs.imageSizeBytes must be a non-negative number');
      }
    }

    if (outputs.layers !== undefined) {
      if (typeof outputs.layers !== 'number' || !Number.isInteger(outputs.layers) || outputs.layers < 0) {
        errors.push('outputs.layers must be a non-negative integer');
      }
    }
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
    if (metrics.networkBytes !== undefined && (typeof metrics.networkBytes !== 'number' || metrics.networkBytes < 0)) {
      errors.push('metrics.networkBytes must be a non-negative number');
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

  if (r.status === 'success' && typeof r.outputs === 'object' && r.outputs !== null) {
    const outputs = r.outputs as BuildOutputs;
    if (!outputs.imageName && !outputs.imageDigest) {
      errors.push('success status should include imageName or imageDigest in outputs');
    }
  }

  return { valid: errors.length === 0, errors };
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

describe('Builder Report Contract Tests (T091)', () => {
  const validTaskId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

  describe('Successful Build Report', () => {
    it('should accept valid successful build report', () => {
      const report: BuildReport = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {
          dockerfile: './Dockerfile',
          context: '.',
          tags: ['myapp:latest', 'myapp:v1.0.0'],
          buildArgs: { NODE_ENV: 'production' },
        },
        outputs: {
          imageName: 'myapp:v1.0.0',
          imageDigest: 'sha256:abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890',
          imageSizeBytes: 150000000,
          layers: 12,
          cacheHits: 8,
        },
        errors: [],
        metrics: {
          cpuPercent: 75.5,
          memoryMb: 2048,
          networkBytes: 50000000,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept minimal successful build report', () => {
      const report: BuildReport = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: {
          imageName: 'myapp:latest',
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(true);
    });
  });

  describe('Failed Build Report', () => {
    it('should accept valid failed build report', () => {
      const report: BuildReport = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'failure',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:01:00.000Z',
        durationMs: 60000,
        inputs: {
          dockerfile: './Dockerfile',
        },
        outputs: {
          buildLogs: 'Step 5/10: RUN npm install\nError: npm ERR! code ENOENT',
        },
        errors: [
          {
            code: 'BUILD_FAILED',
            message: 'npm install failed with exit code 1',
            stack: 'Error: npm install failed\n    at DockerBuild.run',
            recoverable: false,
          },
        ],
        metrics: {
          cpuPercent: 50,
          memoryMb: 1024,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(true);
    });

    it('should reject failed report without errors', () => {
      const report = {
        taskId: validTaskId,
        agent: 'builder',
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

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('failure status requires at least one error');
    });
  });

  describe('Required Fields Validation', () => {
    it('should reject report without taskId', () => {
      const report = {
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: { imageName: 'test' },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('taskId must be a string');
    });

    it('should reject report with invalid UUID', () => {
      const report = {
        taskId: 'not-a-uuid',
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: { imageName: 'test' },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('taskId must be a valid UUID v4');
    });

    it('should reject report with wrong agent type', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: { imageName: 'test' },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('agent must be "builder" for build reports');
    });

    it('should reject report with invalid status', () => {
      const report = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'invalid',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: { imageName: 'test' },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('status must be one of'))).toBe(true);
    });
  });

  describe('Output Fields Validation', () => {
    it('should reject invalid image digest format', () => {
      const report = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: {
          imageName: 'test',
          imageDigest: 'invalid-digest',
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('outputs.imageDigest must be a valid sha256 digest');
    });

    it('should reject negative image size', () => {
      const report = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: {
          imageName: 'test',
          imageSizeBytes: -100,
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('outputs.imageSizeBytes must be a non-negative number');
    });
  });

  describe('Metrics Validation', () => {
    it('should reject CPU percent above 100', () => {
      const report = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:05:00.000Z',
        durationMs: 300000,
        inputs: {},
        outputs: { imageName: 'test' },
        errors: [],
        metrics: { cpuPercent: 150 },
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('metrics.cpuPercent must be a number between 0 and 100');
    });
  });

  describe('Push Image Report', () => {
    it('should accept valid push_image report', () => {
      const report: BuildReport = {
        taskId: validTaskId,
        agent: 'builder',
        status: 'success',
        startedAt: '2025-12-25T10:05:00.000Z',
        completedAt: '2025-12-25T10:07:00.000Z',
        durationMs: 120000,
        inputs: {
          imageName: 'myapp:v1.0.0',
          registry: 'registry.example.com',
        },
        outputs: {
          imageName: 'registry.example.com/myapp:v1.0.0',
          imageDigest: 'sha256:fedcba0987654321fedcba0987654321fedcba0987654321fedcba0987654321',
          registryUrl: 'https://registry.example.com/v2/myapp/manifests/v1.0.0',
        },
        errors: [],
        metrics: {
          networkBytes: 150000000,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateBuilderReport(report);
      expect(result.valid).toBe(true);
    });
  });
});
