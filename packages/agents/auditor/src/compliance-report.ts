/**
 * Compliance Report Generator
 *
 * T084: Generates compliance reports for audit requirements.
 */

import { getLogger } from '@devops/core';
import type { State, Workflow, Approval } from '@devops/core';
import type { AuditTrail, AuditEvent, TrailAnalysis } from './workflow-tracer.js';

const logger = getLogger().child({ component: 'ComplianceReportGenerator' });

/** Compliance report request */
export interface ComplianceReportRequest {
  /** Start date (YYYY-MM-DD) */
  startDate: string;
  /** End date (YYYY-MM-DD) */
  endDate: string;
  /** Optional environment filter */
  environment?: 'sandbox' | 'staging' | 'production';
}

/** Compliance violation */
export interface ComplianceViolation {
  /** Violation type */
  type: string;
  /** Associated workflow ID */
  workflowId: string;
  /** Description of the violation */
  description: string;
  /** When the violation occurred */
  timestamp: string;
  /** Severity level */
  severity?: 'low' | 'medium' | 'high' | 'critical';
}

/** Report summary statistics */
export interface ReportSummary {
  /** Total workflows in the period */
  totalWorkflows: number;
  /** Workflows that completed successfully */
  completedWorkflows: number;
  /** Workflows that failed */
  failedWorkflows: number;
  /** Total approval requests */
  totalApprovals: number;
  /** Average approval time in milliseconds */
  averageApprovalTime: number;
  /** Workflows by environment */
  byEnvironment?: Record<string, number>;
  /** Workflows by status */
  byStatus?: Record<string, number>;
}

/** Full compliance report */
export interface ComplianceReport {
  /** When the report was generated */
  generatedAt: string;
  /** Report period */
  period: {
    startDate: string;
    endDate: string;
  };
  /** Summary statistics */
  summary: ReportSummary;
  /** Detected violations */
  violations?: ComplianceViolation[];
  /** Report metadata */
  metadata?: {
    generatedBy: string;
    version: string;
    environment?: string;
  };
}

/** Violation detection rule */
interface ViolationRule {
  /** Rule identifier */
  id: string;
  /** Rule description */
  description: string;
  /** Check function */
  check: (context: ViolationCheckContext) => ComplianceViolation | null;
}

/** Context for violation checking */
interface ViolationCheckContext {
  workflow: Workflow;
  approvals: Approval[];
  trail?: AuditTrail;
  analysis?: TrailAnalysis;
}

/**
 * Default violation detection rules.
 */
const DEFAULT_RULES: ViolationRule[] = [
  {
    id: 'approval_timeout',
    description: 'Approval request exceeded 24-hour timeout',
    check: (ctx) => {
      const TIMEOUT_MS = 24 * 60 * 60 * 1000; // 24 hours

      for (const approval of ctx.approvals) {
        if (approval.status === 'expired') {
          return {
            type: 'approval_timeout',
            workflowId: ctx.workflow.id,
            description: `Approval ${approval.id} expired after 24-hour timeout`,
            timestamp: approval.requestedAt,
            severity: 'medium',
          };
        }

        if (approval.decidedAt) {
          const requestTime = new Date(approval.requestedAt).getTime();
          const decisionTime = new Date(approval.decidedAt).getTime();
          if (decisionTime - requestTime > TIMEOUT_MS) {
            return {
              type: 'approval_timeout',
              workflowId: ctx.workflow.id,
              description: `Approval ${approval.id} took longer than 24 hours`,
              timestamp: approval.decidedAt,
              severity: 'low',
            };
          }
        }
      }

      return null;
    },
  },
  {
    id: 'production_without_approval',
    description: 'Production deployment without required approval',
    check: (ctx) => {
      if (ctx.workflow.environment !== 'production') {
        return null;
      }

      // Check if there's at least one approved production_deploy approval
      const hasProductionApproval = ctx.approvals.some(
        (a) => a.gateType === 'production_deploy' && a.status === 'approved'
      );

      if (!hasProductionApproval && ctx.workflow.status === 'completed') {
        return {
          type: 'production_without_approval',
          workflowId: ctx.workflow.id,
          description: 'Production workflow completed without approval gate',
          timestamp: ctx.workflow.completedAt ?? ctx.workflow.startedAt,
          severity: 'critical',
        };
      }

      return null;
    },
  },
  {
    id: 'unauthorized_resume',
    description: 'Workflow resumed without proper authorization',
    check: (ctx) => {
      if (!ctx.trail) return null;

      // Look for resume events without corresponding approval
      const resumeEvents = ctx.trail.events.filter(
        (e) => e.type === 'workflow_resumed'
      );

      for (const resumeEvent of resumeEvents) {
        // Check if there's a resume approval
        const hasResumeApproval = ctx.approvals.some(
          (a) =>
            a.gateType === 'workflow_resume' &&
            a.status === 'approved' &&
            new Date(a.decidedAt ?? '').getTime() <=
              new Date(resumeEvent.timestamp).getTime()
        );

        if (!hasResumeApproval && ctx.workflow.environment === 'production') {
          return {
            type: 'unauthorized_resume',
            workflowId: ctx.workflow.id,
            description: 'Production workflow resumed without approval',
            timestamp: resumeEvent.timestamp,
            severity: 'high',
          };
        }
      }

      return null;
    },
  },
  {
    id: 'incomplete_audit_trail',
    description: 'Audit trail is incomplete or has inconsistencies',
    check: (ctx) => {
      if (!ctx.analysis) return null;

      if (!ctx.analysis.isComplete || !ctx.analysis.isValid) {
        return {
          type: 'incomplete_audit_trail',
          workflowId: ctx.workflow.id,
          description: `Audit trail issues: ${ctx.analysis.issues.join(', ')}`,
          timestamp: ctx.workflow.startedAt,
          severity: 'medium',
        };
      }

      return null;
    },
  },
  {
    id: 'excessive_retries',
    description: 'Workflow had excessive task retries',
    check: (ctx) => {
      // This would check task retry counts from the trail
      if (!ctx.trail) return null;

      const failedTasks = ctx.trail.events.filter(
        (e) => e.type === 'task_failed'
      );

      // If more than 5 task failures, flag as concerning
      if (failedTasks.length > 5) {
        return {
          type: 'excessive_retries',
          workflowId: ctx.workflow.id,
          description: `Workflow had ${failedTasks.length} task failures`,
          timestamp: failedTasks[failedTasks.length - 1].timestamp,
          severity: 'low',
        };
      }

      return null;
    },
  },
];

/**
 * ComplianceReportGenerator - Creates compliance reports from workflow data.
 */
export class ComplianceReportGenerator {
  private rules: ViolationRule[];

  constructor(customRules?: ViolationRule[]) {
    this.rules = customRules ?? DEFAULT_RULES;
  }

  /**
   * Generate a compliance report.
   */
  async generateReport(
    request: ComplianceReportRequest,
    state: State,
    trails?: Map<string, AuditTrail>,
    analyses?: Map<string, TrailAnalysis>
  ): Promise<ComplianceReport> {
    const startTime = Date.now();
    logger.info({ request }, 'Generating compliance report');

    // Filter workflows by date range
    const workflows = this.filterWorkflowsByPeriod(
      Object.values(state.workflows),
      request.startDate,
      request.endDate
    );

    // Filter by environment if specified
    const filteredWorkflows = request.environment
      ? workflows.filter((w) => w.environment === request.environment)
      : workflows;

    // Calculate summary
    const summary = this.calculateSummary(filteredWorkflows, state.approvals);

    // Detect violations
    const violations = this.detectViolations(
      filteredWorkflows,
      state.approvals,
      trails,
      analyses
    );

    const report: ComplianceReport = {
      generatedAt: new Date().toISOString(),
      period: {
        startDate: request.startDate,
        endDate: request.endDate,
      },
      summary,
      violations: violations.length > 0 ? violations : undefined,
      metadata: {
        generatedBy: 'auditor-agent',
        version: '1.0.0',
        environment: request.environment,
      },
    };

    logger.info(
      {
        workflowCount: filteredWorkflows.length,
        violationCount: violations.length,
        durationMs: Date.now() - startTime,
      },
      'Compliance report generated'
    );

    return report;
  }

  /**
   * Filter workflows by date range.
   */
  private filterWorkflowsByPeriod(
    workflows: Workflow[],
    startDate: string,
    endDate: string
  ): Workflow[] {
    const start = new Date(startDate).getTime();
    const end = new Date(endDate + 'T23:59:59.999Z').getTime();

    return workflows.filter((w) => {
      const workflowTime = new Date(w.startedAt).getTime();
      return workflowTime >= start && workflowTime <= end;
    });
  }

  /**
   * Calculate summary statistics.
   */
  private calculateSummary(
    workflows: Workflow[],
    approvals: Record<string, Approval>
  ): ReportSummary {
    const byEnvironment: Record<string, number> = {};
    const byStatus: Record<string, number> = {};
    let completedCount = 0;
    let failedCount = 0;

    for (const workflow of workflows) {
      // Count by environment
      byEnvironment[workflow.environment] =
        (byEnvironment[workflow.environment] ?? 0) + 1;

      // Count by status
      byStatus[workflow.status] = (byStatus[workflow.status] ?? 0) + 1;

      if (workflow.status === 'completed') {
        completedCount++;
      } else if (workflow.status === 'failed') {
        failedCount++;
      }
    }

    // Get approvals for these workflows
    const workflowIds = new Set(workflows.map((w) => w.id));
    const relevantApprovals = Object.values(approvals).filter((a) =>
      workflowIds.has(a.workflowId)
    );

    // Calculate average approval time
    let totalApprovalTime = 0;
    let decidedApprovals = 0;

    for (const approval of relevantApprovals) {
      if (approval.decidedAt) {
        const requestTime = new Date(approval.requestedAt).getTime();
        const decisionTime = new Date(approval.decidedAt).getTime();
        totalApprovalTime += decisionTime - requestTime;
        decidedApprovals++;
      }
    }

    const averageApprovalTime =
      decidedApprovals > 0 ? totalApprovalTime / decidedApprovals : 0;

    return {
      totalWorkflows: workflows.length,
      completedWorkflows: completedCount,
      failedWorkflows: failedCount,
      totalApprovals: relevantApprovals.length,
      averageApprovalTime,
      byEnvironment,
      byStatus,
    };
  }

  /**
   * Detect compliance violations.
   */
  private detectViolations(
    workflows: Workflow[],
    approvals: Record<string, Approval>,
    trails?: Map<string, AuditTrail>,
    analyses?: Map<string, TrailAnalysis>
  ): ComplianceViolation[] {
    const violations: ComplianceViolation[] = [];

    for (const workflow of workflows) {
      // Get approvals for this workflow
      const workflowApprovals = Object.values(approvals).filter(
        (a) => a.workflowId === workflow.id
      );

      const context: ViolationCheckContext = {
        workflow,
        approvals: workflowApprovals,
        trail: trails?.get(workflow.id),
        analysis: analyses?.get(workflow.id),
      };

      // Run each rule
      for (const rule of this.rules) {
        try {
          const violation = rule.check(context);
          if (violation) {
            violations.push(violation);
          }
        } catch (error) {
          logger.warn(
            { ruleId: rule.id, workflowId: workflow.id, error },
            'Rule check failed'
          );
        }
      }
    }

    // Sort by severity and timestamp
    const severityOrder = { critical: 0, high: 1, medium: 2, low: 3 };
    violations.sort((a, b) => {
      const severityDiff =
        (severityOrder[a.severity ?? 'low'] ?? 3) -
        (severityOrder[b.severity ?? 'low'] ?? 3);
      if (severityDiff !== 0) return severityDiff;
      return (
        new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
      );
    });

    return violations;
  }

  /**
   * Add a custom violation rule.
   */
  addRule(rule: ViolationRule): void {
    this.rules.push(rule);
  }

  /**
   * Remove a violation rule by ID.
   */
  removeRule(ruleId: string): boolean {
    const index = this.rules.findIndex((r) => r.id === ruleId);
    if (index !== -1) {
      this.rules.splice(index, 1);
      return true;
    }
    return false;
  }
}

// Singleton instance
let generatorInstance: ComplianceReportGenerator | null = null;

/**
 * Get the ComplianceReportGenerator singleton.
 */
export function getComplianceReportGenerator(): ComplianceReportGenerator {
  if (!generatorInstance) {
    generatorInstance = new ComplianceReportGenerator();
  }
  return generatorInstance;
}

/**
 * Create a new ComplianceReportGenerator (for testing).
 */
export function createComplianceReportGenerator(
  rules?: ViolationRule[]
): ComplianceReportGenerator {
  return new ComplianceReportGenerator(rules);
}
