/**
 * Monitor Agent Package
 *
 * T119: Exports for the monitor agent package.
 */

// Main agent
export {
  MonitorAgent,
  getMonitorAgent,
  createMonitorAgent,
  type MonitorTaskType,
  type CheckHealthInputs,
  type CollectMetricsInputs,
  type EvaluateAlertsInputs,
  type GetStatusInputs,
  type ConfigureAlertsInputs,
  type MonitorOutputs,
  type MonitorStatus,
} from './monitor-agent.js';

// Health checker
export {
  HealthChecker,
  getHealthChecker,
  createHealthChecker,
  type HealthStatus,
  type ComponentCheck,
  type HttpHealthCheckConfig,
  type HealthCheckResult,
  type AggregatedHealth,
} from './health-checker.js';

// Metrics collector
export {
  MetricsCollector,
  getMetricsCollector,
  createMetricsCollector,
  type MetricType,
  type CollectedMetric,
  type HistogramBucket,
  type ScrapeConfig,
  type ScrapeResult,
  type MetricQuery,
} from './metrics-collector.js';

// Alert checker
export {
  AlertChecker,
  getAlertChecker,
  createAlertChecker,
  type AlertSeverity,
  type AlertState,
  type ComparisonOperator,
  type AlertRule,
  type Alert,
  type AlertEvaluationResult,
  type AlertSummary,
} from './alert-checker.js';
