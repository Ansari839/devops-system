/**
 * Contract Test: Monitor Agent Report
 *
 * T112: Validates check_health and collect_metrics task reports against schema.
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

/** Health status */
type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown';

/** Check result for individual component */
interface ComponentCheck {
  name: string;
  status: HealthStatus;
  responseTimeMs?: number;
  message?: string;
}

/** Endpoint health result */
interface EndpointHealth {
  url: string;
  status: HealthStatus;
  statusCode?: number;
  responseTimeMs: number;
  lastChecked: string;
  checks?: ComponentCheck[];
}

/** Collected metric */
interface CollectedMetric {
  name: string;
  type: 'counter' | 'gauge' | 'histogram' | 'summary';
  value: number;
  labels?: Record<string, string>;
  timestamp: string;
}

/** Alert status */
interface AlertStatus {
  name: string;
  severity: 'info' | 'warning' | 'critical';
  firing: boolean;
  message: string;
  startsAt?: string;
  endsAt?: string;
}

/** Monitor-specific outputs */
interface MonitorOutputs {
  /** Target that was monitored */
  target?: string;
  /** Overall health status */
  healthStatus?: HealthStatus;
  /** Individual endpoint health results */
  endpoints?: EndpointHealth[];
  /** Collected metrics */
  metrics?: CollectedMetric[];
  /** Active alerts */
  alerts?: AlertStatus[];
  /** Total endpoints checked */
  endpointsChecked?: number;
  /** Number of healthy endpoints */
  healthyEndpoints?: number;
  /** Number of unhealthy endpoints */
  unhealthyEndpoints?: number;
  /** Total metrics collected */
  metricsCollected?: number;
  /** Error message if any */
  error?: string;
}

/** Full report structure */
interface MonitorReport {
  taskId: string;
  agent: AgentType;
  status: ReportStatus;
  startedAt: string;
  completedAt: string;
  durationMs: number;
  inputs: Record<string, unknown>;
  outputs: MonitorOutputs;
  errors: ReportError[];
  metrics: ReportMetrics;
  schemaVersion: string;
}

/** UUID v4 validation regex */
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Validate monitor report structure.
 */
function validateMonitorReport(report: unknown): { valid: boolean; errors: string[] } {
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

  // Required: agent (must be 'monitor')
  if (r.agent !== 'monitor') {
    errors.push('agent must be "monitor" for monitor reports');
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
    const outputs = r.outputs as MonitorOutputs;
    validateMonitorOutputs(outputs, errors);
  }

  // Required: errors (array)
  if (!Array.isArray(r.errors)) {
    errors.push('errors must be an array');
  } else {
    (r.errors as unknown[]).forEach((error, index) => {
      validateReportError(error, index, errors);
    });
  }

  // Required: metrics (object)
  if (typeof r.metrics !== 'object' || r.metrics === null) {
    errors.push('metrics must be an object');
  }

  // Required: schemaVersion
  if (typeof r.schemaVersion !== 'string') {
    errors.push('schemaVersion must be a string');
  }

  // Logical validations
  if (r.status === 'failure' && Array.isArray(r.errors) && r.errors.length === 0) {
    errors.push('failure status requires at least one error');
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate monitor-specific output fields.
 */
function validateMonitorOutputs(outputs: MonitorOutputs, errors: string[]): void {
  // Validate healthStatus
  if (outputs.healthStatus !== undefined) {
    const validHealthStatuses: HealthStatus[] = ['healthy', 'degraded', 'unhealthy', 'unknown'];
    if (!validHealthStatuses.includes(outputs.healthStatus)) {
      errors.push(`outputs.healthStatus must be one of: ${validHealthStatuses.join(', ')}`);
    }
  }

  // Validate endpoints array
  if (outputs.endpoints !== undefined) {
    if (!Array.isArray(outputs.endpoints)) {
      errors.push('outputs.endpoints must be an array if provided');
    } else {
      outputs.endpoints.forEach((endpoint, index) => {
        validateEndpointHealth(endpoint, index, errors);
      });
    }
  }

  // Validate metrics array
  if (outputs.metrics !== undefined) {
    if (!Array.isArray(outputs.metrics)) {
      errors.push('outputs.metrics must be an array if provided');
    } else {
      outputs.metrics.forEach((metric, index) => {
        validateCollectedMetric(metric, index, errors);
      });
    }
  }

  // Validate alerts array
  if (outputs.alerts !== undefined) {
    if (!Array.isArray(outputs.alerts)) {
      errors.push('outputs.alerts must be an array if provided');
    } else {
      outputs.alerts.forEach((alert, index) => {
        validateAlertStatus(alert, index, errors);
      });
    }
  }

  // Validate count fields
  if (outputs.endpointsChecked !== undefined) {
    if (typeof outputs.endpointsChecked !== 'number' || outputs.endpointsChecked < 0) {
      errors.push('outputs.endpointsChecked must be a non-negative number');
    }
  }

  if (outputs.healthyEndpoints !== undefined) {
    if (typeof outputs.healthyEndpoints !== 'number' || outputs.healthyEndpoints < 0) {
      errors.push('outputs.healthyEndpoints must be a non-negative number');
    }
  }

  if (outputs.metricsCollected !== undefined) {
    if (typeof outputs.metricsCollected !== 'number' || outputs.metricsCollected < 0) {
      errors.push('outputs.metricsCollected must be a non-negative number');
    }
  }
}

/**
 * Validate endpoint health entry.
 */
function validateEndpointHealth(endpoint: unknown, index: number, errors: string[]): void {
  const prefix = `outputs.endpoints[${index}]`;

  if (typeof endpoint !== 'object' || endpoint === null) {
    errors.push(`${prefix} must be an object`);
    return;
  }

  const e = endpoint as Record<string, unknown>;

  if (typeof e.url !== 'string') {
    errors.push(`${prefix}.url must be a string`);
  }

  const validHealthStatuses: HealthStatus[] = ['healthy', 'degraded', 'unhealthy', 'unknown'];
  if (!validHealthStatuses.includes(e.status as HealthStatus)) {
    errors.push(`${prefix}.status must be one of: ${validHealthStatuses.join(', ')}`);
  }

  if (e.statusCode !== undefined && typeof e.statusCode !== 'number') {
    errors.push(`${prefix}.statusCode must be a number if provided`);
  }

  if (typeof e.responseTimeMs !== 'number' || e.responseTimeMs < 0) {
    errors.push(`${prefix}.responseTimeMs must be a non-negative number`);
  }

  if (typeof e.lastChecked !== 'string') {
    errors.push(`${prefix}.lastChecked must be a string`);
  }
}

/**
 * Validate collected metric entry.
 */
function validateCollectedMetric(metric: unknown, index: number, errors: string[]): void {
  const prefix = `outputs.metrics[${index}]`;

  if (typeof metric !== 'object' || metric === null) {
    errors.push(`${prefix} must be an object`);
    return;
  }

  const m = metric as Record<string, unknown>;

  if (typeof m.name !== 'string') {
    errors.push(`${prefix}.name must be a string`);
  }

  const validTypes = ['counter', 'gauge', 'histogram', 'summary'];
  if (!validTypes.includes(m.type as string)) {
    errors.push(`${prefix}.type must be one of: ${validTypes.join(', ')}`);
  }

  if (typeof m.value !== 'number') {
    errors.push(`${prefix}.value must be a number`);
  }

  if (m.labels !== undefined && (typeof m.labels !== 'object' || m.labels === null)) {
    errors.push(`${prefix}.labels must be an object if provided`);
  }

  if (typeof m.timestamp !== 'string') {
    errors.push(`${prefix}.timestamp must be a string`);
  }
}

/**
 * Validate alert status entry.
 */
function validateAlertStatus(alert: unknown, index: number, errors: string[]): void {
  const prefix = `outputs.alerts[${index}]`;

  if (typeof alert !== 'object' || alert === null) {
    errors.push(`${prefix} must be an object`);
    return;
  }

  const a = alert as Record<string, unknown>;

  if (typeof a.name !== 'string') {
    errors.push(`${prefix}.name must be a string`);
  }

  const validSeverities = ['info', 'warning', 'critical'];
  if (!validSeverities.includes(a.severity as string)) {
    errors.push(`${prefix}.severity must be one of: ${validSeverities.join(', ')}`);
  }

  if (typeof a.firing !== 'boolean') {
    errors.push(`${prefix}.firing must be a boolean`);
  }

  if (typeof a.message !== 'string') {
    errors.push(`${prefix}.message must be a string`);
  }
}

/**
 * Validate a report error entry.
 */
function validateReportError(error: unknown, index: number, errors: string[]): void {
  const prefix = `errors[${index}]`;

  if (typeof error !== 'object' || error === null) {
    errors.push(`${prefix} must be an object`);
    return;
  }

  const e = error as Record<string, unknown>;

  if (typeof e.code !== 'string') {
    errors.push(`${prefix}.code must be a string`);
  }

  if (typeof e.message !== 'string') {
    errors.push(`${prefix}.message must be a string`);
  }

  if (typeof e.recoverable !== 'boolean') {
    errors.push(`${prefix}.recoverable must be a boolean`);
  }
}

describe('Monitor Report Contract Tests (T112)', () => {
  const validTaskId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

  describe('Successful Health Check Report', () => {
    it('should accept valid successful health check report', () => {
      const report: MonitorReport = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {
          target: 'myapp',
          namespace: 'production',
          endpoints: ['/health', '/ready'],
        },
        outputs: {
          target: 'myapp',
          healthStatus: 'healthy',
          endpoints: [
            {
              url: 'http://myapp.production.svc.cluster.local/health',
              status: 'healthy',
              statusCode: 200,
              responseTimeMs: 45,
              lastChecked: '2025-12-25T10:00:05.000Z',
              checks: [
                { name: 'database', status: 'healthy', responseTimeMs: 12 },
                { name: 'cache', status: 'healthy', responseTimeMs: 3 },
              ],
            },
            {
              url: 'http://myapp.production.svc.cluster.local/ready',
              status: 'healthy',
              statusCode: 200,
              responseTimeMs: 25,
              lastChecked: '2025-12-25T10:00:05.000Z',
            },
          ],
          endpointsChecked: 2,
          healthyEndpoints: 2,
          unhealthyEndpoints: 0,
        },
        errors: [],
        metrics: {
          cpuPercent: 5.5,
          memoryMb: 128,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept minimal successful health check report', () => {
      const report: MonitorReport = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {
          healthStatus: 'healthy',
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(true);
    });
  });

  describe('Degraded Health Report', () => {
    it('should accept valid degraded health report', () => {
      const report: MonitorReport = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'partial',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {
          healthStatus: 'degraded',
          endpoints: [
            {
              url: 'http://myapp.production.svc.cluster.local/health',
              status: 'healthy',
              statusCode: 200,
              responseTimeMs: 45,
              lastChecked: '2025-12-25T10:00:05.000Z',
            },
            {
              url: 'http://myapp.production.svc.cluster.local/ready',
              status: 'unhealthy',
              statusCode: 503,
              responseTimeMs: 250,
              lastChecked: '2025-12-25T10:00:05.000Z',
            },
          ],
          endpointsChecked: 2,
          healthyEndpoints: 1,
          unhealthyEndpoints: 1,
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(true);
    });
  });

  describe('Metrics Collection Report', () => {
    it('should accept valid metrics collection report', () => {
      const report: MonitorReport = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:10.000Z',
        durationMs: 10000,
        inputs: {
          scrapeTarget: 'http://myapp:9090/metrics',
          scrapeInterval: '30s',
        },
        outputs: {
          target: 'myapp',
          metricsCollected: 150,
          metrics: [
            {
              name: 'http_requests_total',
              type: 'counter',
              value: 12345,
              labels: { method: 'GET', path: '/api/users', status: '200' },
              timestamp: '2025-12-25T10:00:10.000Z',
            },
            {
              name: 'http_request_duration_seconds',
              type: 'histogram',
              value: 0.125,
              labels: { method: 'GET', path: '/api/users' },
              timestamp: '2025-12-25T10:00:10.000Z',
            },
            {
              name: 'process_cpu_seconds_total',
              type: 'counter',
              value: 1234.56,
              timestamp: '2025-12-25T10:00:10.000Z',
            },
            {
              name: 'go_goroutines',
              type: 'gauge',
              value: 42,
              timestamp: '2025-12-25T10:00:10.000Z',
            },
          ],
        },
        errors: [],
        metrics: {
          networkBytes: 15000,
        },
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(true);
    });
  });

  describe('Alert Status Report', () => {
    it('should accept valid alert status report', () => {
      const report: MonitorReport = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:02.000Z',
        durationMs: 2000,
        inputs: {
          alertmanagerUrl: 'http://alertmanager:9093',
        },
        outputs: {
          alerts: [
            {
              name: 'HighErrorRate',
              severity: 'critical',
              firing: true,
              message: 'Error rate above 5% for 5 minutes',
              startsAt: '2025-12-25T09:55:00.000Z',
            },
            {
              name: 'HighLatency',
              severity: 'warning',
              firing: false,
              message: 'P99 latency above 500ms',
              startsAt: '2025-12-25T09:30:00.000Z',
              endsAt: '2025-12-25T09:45:00.000Z',
            },
          ],
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(true);
    });
  });

  describe('Failed Monitor Report', () => {
    it('should accept valid failed monitor report', () => {
      const report: MonitorReport = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'failure',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:30.000Z',
        durationMs: 30000,
        inputs: {
          target: 'myapp',
        },
        outputs: {
          target: 'myapp',
          healthStatus: 'unhealthy',
          error: 'Connection timeout to target',
        },
        errors: [
          {
            code: 'HEALTH_CHECK_FAILED',
            message: 'Connection timeout after 30s',
            recoverable: true,
          },
        ],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(true);
    });

    it('should reject failed report without errors', () => {
      const report = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'failure',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:30.000Z',
        durationMs: 30000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('failure status requires at least one error');
    });
  });

  describe('Required Fields Validation', () => {
    it('should reject report without taskId', () => {
      const report = {
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('taskId must be a string');
    });

    it('should reject report with wrong agent type', () => {
      const report = {
        taskId: validTaskId,
        agent: 'deployer',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {},
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('agent must be "monitor" for monitor reports');
    });
  });

  describe('Output Fields Validation', () => {
    it('should reject invalid health status', () => {
      const report = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {
          healthStatus: 'invalid-status',
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('healthStatus'))).toBe(true);
    });

    it('should reject invalid metric type', () => {
      const report = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {
          metrics: [
            {
              name: 'test_metric',
              type: 'invalid-type',
              value: 123,
              timestamp: '2025-12-25T10:00:05.000Z',
            },
          ],
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('type must be one of'))).toBe(true);
    });

    it('should reject invalid alert severity', () => {
      const report = {
        taskId: validTaskId,
        agent: 'monitor',
        status: 'success',
        startedAt: '2025-12-25T10:00:00.000Z',
        completedAt: '2025-12-25T10:00:05.000Z',
        durationMs: 5000,
        inputs: {},
        outputs: {
          alerts: [
            {
              name: 'TestAlert',
              severity: 'invalid-severity',
              firing: true,
              message: 'Test alert message',
            },
          ],
        },
        errors: [],
        metrics: {},
        schemaVersion: '1.0.0',
      };

      const result = validateMonitorReport(report);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('severity must be one of'))).toBe(true);
    });
  });
});
