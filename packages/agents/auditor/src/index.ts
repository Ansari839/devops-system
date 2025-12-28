/**
 * Auditor Agent Package
 *
 * Exports all auditor-related functionality.
 */

// Main agent
export {
  AuditorAgent,
  getAuditorAgent,
  createAuditorAgent,
  type AuditorTaskType,
  type AggregateLogsInputs,
  type GenerateReportInputs,
} from './auditor-agent.js';

// Log aggregation
export {
  LogAggregator,
  getLogAggregator,
  createLogAggregator,
  InMemoryLogSource,
  FileLogSource,
  type LogEntry,
  type LogSource,
  type LogQueryOptions,
  type AggregationResult,
} from './log-aggregator.js';

// Workflow tracing
export {
  WorkflowTracer,
  getWorkflowTracer,
  createWorkflowTracer,
  type AuditEventType,
  type AuditEvent,
  type AuditTrail,
  type TrailAnalysis,
  type TrailMetrics,
} from './workflow-tracer.js';

// Compliance reporting
export {
  ComplianceReportGenerator,
  getComplianceReportGenerator,
  createComplianceReportGenerator,
  type ComplianceReportRequest,
  type ComplianceViolation,
  type ReportSummary,
  type ComplianceReport,
} from './compliance-report.js';

// Audit export
export {
  AuditExporter,
  getAuditExporter,
  createAuditExporter,
  type ExportFormat,
  type ExportDestination,
  type ExportConfig,
  type ExportResult,
  type ArchiveMetadata,
} from './audit-exporter.js';
