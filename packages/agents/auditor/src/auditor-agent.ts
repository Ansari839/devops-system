/**
 * Auditor Agent
 *
 * T081: Agent responsible for audit trail aggregation and compliance reporting.
 */

import type { AgentType } from '@devops/core';
import { BaseAgent, type TaskContext, type TaskResult, getLogger } from '@devops/core';
import { getLogAggregator, LogAggregator, type LogQueryOptions } from './log-aggregator.js';
import { getWorkflowTracer, WorkflowTracer, type AuditTrail } from './workflow-tracer.js';
import {
  getComplianceReportGenerator,
  ComplianceReportGenerator,
  type ComplianceReportRequest,
  type ComplianceReport,
} from './compliance-report.js';
import { getAuditExporter, AuditExporter, type ExportResult } from './audit-exporter.js';

const logger = getLogger().child({ component: 'AuditorAgent' });

/** Auditor task types */
export type AuditorTaskType = 'aggregate_logs' | 'generate_report';

/** Aggregate logs task inputs */
export interface AggregateLogsInputs {
  /** Workflow ID to aggregate logs for */
  workflowId: string;
  /** Optional query options */
  options?: LogQueryOptions;
  /** Whether to build full audit trail */
  buildTrail?: boolean;
  /** Whether to export to cold storage */
  export?: boolean;
}

/** Generate report task inputs */
export interface GenerateReportInputs {
  /** Start date (YYYY-MM-DD) */
  startDate: string;
  /** End date (YYYY-MM-DD) */
  endDate: string;
  /** Optional environment filter */
  environment?: 'sandbox' | 'staging' | 'production';
  /** Whether to export the report */
  export?: boolean;
}

/**
 * AuditorAgent - Handles audit trail aggregation and compliance reporting.
 */
export class AuditorAgent extends BaseAgent {
  readonly type: AgentType = 'auditor';

  private logAggregator: LogAggregator;
  private workflowTracer: WorkflowTracer;
  private reportGenerator: ComplianceReportGenerator;
  private auditExporter: AuditExporter;

  constructor() {
    super({
      taskTimeoutMs: 300000, // 5 minutes for aggregation
      maxConcurrency: 2,
    });

    this.logAggregator = getLogAggregator();
    this.workflowTracer = getWorkflowTracer();
    this.reportGenerator = getComplianceReportGenerator();
    this.auditExporter = getAuditExporter();
  }

  /**
   * Initialize the auditor agent.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Auditor Agent');
    // Additional initialization (e.g., register log sources) could go here
    logger.info('Auditor Agent initialized');
  }

  /**
   * Stop the auditor agent.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Auditor Agent');
    logger.info('Auditor Agent stopped');
  }

  /**
   * Execute an auditor task.
   */
  protected async execute(context: TaskContext): Promise<TaskResult> {
    const taskType = context.inputs.taskType as AuditorTaskType;

    logger.debug({ taskId: context.taskId, taskType }, 'Executing auditor task');

    switch (taskType) {
      case 'aggregate_logs':
        return this.aggregateLogs(context.inputs as unknown as AggregateLogsInputs);

      case 'generate_report':
        return this.generateReport(context.inputs as unknown as GenerateReportInputs);

      default:
        // Try to infer from inputs
        if ('workflowId' in context.inputs) {
          return this.aggregateLogs(context.inputs as unknown as AggregateLogsInputs);
        }
        if ('startDate' in context.inputs && 'endDate' in context.inputs) {
          return this.generateReport(context.inputs as unknown as GenerateReportInputs);
        }

        return {
          status: 'failure',
          outputs: {
            error: `Unknown auditor task type: ${taskType}`,
          },
        };
    }
  }

  /**
   * Aggregate logs for a workflow.
   */
  private async aggregateLogs(inputs: AggregateLogsInputs): Promise<TaskResult> {
    const { workflowId, options, buildTrail = true, export: shouldExport = false } = inputs;

    logger.info({ workflowId }, 'Aggregating logs');

    try {
      // Aggregate logs from all sources
      const aggregationResult = await this.logAggregator.aggregateLogs(workflowId, options);

      let trail: AuditTrail | undefined;
      let exportResult: ExportResult | undefined;

      // Build audit trail if requested
      if (buildTrail) {
        trail = await this.workflowTracer.buildAuditTrail(
          workflowId,
          aggregationResult.logs
        );

        // Analyze the trail
        const analysis = this.workflowTracer.analyzeTrail(trail);

        // Export if requested
        if (shouldExport && trail) {
          exportResult = await this.auditExporter.exportAuditTrail(trail);
        }

        logger.info(
          {
            workflowId,
            logCount: aggregationResult.totalEntries,
            eventCount: trail.events.length,
            isComplete: analysis.isComplete,
          },
          'Logs aggregated and trail built'
        );

        return {
          status: 'success',
          outputs: {
            workflowId,
            logsAggregated: aggregationResult.totalEntries,
            sourcesQueried: aggregationResult.sources,
            failedSources: aggregationResult.failedSources,
            trail,
            analysis,
            exportResult,
          },
        };
      }

      logger.info(
        { workflowId, logCount: aggregationResult.totalEntries },
        'Logs aggregated'
      );

      return {
        status: 'success',
        outputs: {
          workflowId,
          logsAggregated: aggregationResult.totalEntries,
          sourcesQueried: aggregationResult.sources,
          failedSources: aggregationResult.failedSources,
          logs: aggregationResult.logs,
        },
      };
    } catch (error) {
      logger.error({ workflowId, error }, 'Log aggregation failed');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Log aggregation failed',
        },
      };
    }
  }

  /**
   * Generate a compliance report.
   */
  private async generateReport(inputs: GenerateReportInputs): Promise<TaskResult> {
    const { startDate, endDate, environment, export: shouldExport = false } = inputs;

    logger.info({ startDate, endDate, environment }, 'Generating compliance report');

    try {
      const request: ComplianceReportRequest = {
        startDate,
        endDate,
        environment,
      };

      // We need state data - in a real implementation, this would come from StateManager
      // For now, we'll create an empty state (the actual implementation would inject this)
      const state = {
        version: '1.0.0',
        lastUpdated: new Date().toISOString(),
        workflows: {},
        tasks: {},
        approvals: {},
        agents: {},
        locks: {},
      };

      const report = await this.reportGenerator.generateReport(request, state);

      let exportResult: ExportResult | undefined;
      if (shouldExport) {
        exportResult = await this.auditExporter.exportComplianceReport(report);
      }

      logger.info(
        {
          period: report.period,
          totalWorkflows: report.summary.totalWorkflows,
          violations: report.violations?.length ?? 0,
        },
        'Compliance report generated'
      );

      return {
        status: 'success',
        outputs: {
          report,
          exportResult,
        },
      };
    } catch (error) {
      logger.error({ startDate, endDate, error }, 'Report generation failed');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Report generation failed',
        },
      };
    }
  }

  /**
   * Get audit trail for a workflow.
   */
  async getAuditTrail(workflowId: string): Promise<AuditTrail> {
    const result = await this.logAggregator.aggregateLogs(workflowId);
    return this.workflowTracer.buildAuditTrail(workflowId, result.logs);
  }

  /**
   * Generate compliance report with state.
   */
  async generateComplianceReport(
    request: ComplianceReportRequest,
    state: Parameters<ComplianceReportGenerator['generateReport']>[1]
  ): Promise<ComplianceReport> {
    return this.reportGenerator.generateReport(request, state);
  }

  /**
   * Get the log aggregator.
   */
  getLogAggregator(): LogAggregator {
    return this.logAggregator;
  }

  /**
   * Get the workflow tracer.
   */
  getWorkflowTracer(): WorkflowTracer {
    return this.workflowTracer;
  }

  /**
   * Get the report generator.
   */
  getReportGenerator(): ComplianceReportGenerator {
    return this.reportGenerator;
  }

  /**
   * Get the audit exporter.
   */
  getAuditExporter(): AuditExporter {
    return this.auditExporter;
  }
}

// Singleton instance
let auditorInstance: AuditorAgent | null = null;

/**
 * Get the Auditor Agent instance.
 */
export function getAuditorAgent(): AuditorAgent {
  if (!auditorInstance) {
    auditorInstance = new AuditorAgent();
  }
  return auditorInstance;
}

/**
 * Create a new Auditor Agent (for testing).
 */
export function createAuditorAgent(): AuditorAgent {
  return new AuditorAgent();
}
