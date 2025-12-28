/**
 * Compliance Report View Component
 *
 * T089: Displays compliance report data.
 */

'use client';

import { useMemo } from 'react';

/** Violation severity */
type Severity = 'low' | 'medium' | 'high' | 'critical';

/** Violation entry */
export interface Violation {
  type: string;
  workflowId: string;
  description: string;
  timestamp: string;
  severity?: Severity;
}

/** Report summary */
export interface ReportSummary {
  totalWorkflows: number;
  completedWorkflows: number;
  failedWorkflows: number;
  totalApprovals: number;
  averageApprovalTime: number;
  byEnvironment?: Record<string, number>;
  byStatus?: Record<string, number>;
}

/** Compliance report */
export interface ComplianceReport {
  generatedAt: string;
  period: {
    startDate: string;
    endDate: string;
  };
  summary: ReportSummary;
  violations?: Violation[];
  metadata?: {
    generatedBy: string;
    version: string;
    environment?: string;
  };
}

/** Component props */
interface ComplianceReportViewProps {
  report: ComplianceReport;
  className?: string;
}

/** Severity colors */
const SEVERITY_COLORS: Record<Severity, string> = {
  low: 'bg-blue-100 text-blue-800 border-blue-200',
  medium: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  high: 'bg-orange-100 text-orange-800 border-orange-200',
  critical: 'bg-red-100 text-red-800 border-red-200',
};

/**
 * Format date for display.
 */
function formatDate(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

/**
 * Format duration in milliseconds.
 */
function formatDuration(ms: number): string {
  if (ms === 0) return 'N/A';
  if (ms < 60000) return `${Math.round(ms / 1000)}s`;
  if (ms < 3600000) return `${Math.round(ms / 60000)}m`;
  return `${(ms / 3600000).toFixed(1)}h`;
}

/**
 * Summary card component.
 */
function SummaryCard({
  label,
  value,
  subValue,
  colorClass = 'text-gray-900',
}: {
  label: string;
  value: string | number;
  subValue?: string;
  colorClass?: string;
}) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <dt className="text-sm font-medium text-gray-500">{label}</dt>
      <dd className={`mt-1 text-2xl font-semibold ${colorClass}`}>{value}</dd>
      {subValue && <dd className="mt-1 text-xs text-gray-400">{subValue}</dd>}
    </div>
  );
}

/**
 * Violation row component.
 */
function ViolationRow({ violation }: { violation: Violation }) {
  const severityClass = SEVERITY_COLORS[violation.severity ?? 'low'];

  return (
    <tr className="hover:bg-gray-50">
      <td className="whitespace-nowrap px-4 py-3">
        <span
          className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${severityClass}`}
        >
          {violation.severity ?? 'low'}
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="font-medium text-gray-900">{violation.type}</div>
        <div className="text-sm text-gray-500">{violation.description}</div>
      </td>
      <td className="whitespace-nowrap px-4 py-3 font-mono text-sm text-gray-500">
        {violation.workflowId.slice(0, 8)}...
      </td>
      <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-500">
        {formatDate(violation.timestamp)}
      </td>
    </tr>
  );
}

/**
 * Environment distribution chart (simple bar representation).
 */
function EnvironmentDistribution({ data }: { data: Record<string, number> }) {
  const total = Object.values(data).reduce((a, b) => a + b, 0);
  if (total === 0) return null;

  const colors: Record<string, string> = {
    sandbox: 'bg-blue-500',
    staging: 'bg-yellow-500',
    production: 'bg-green-500',
  };

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium text-gray-700">By Environment</h4>
      <div className="h-4 flex overflow-hidden rounded-full bg-gray-100">
        {Object.entries(data).map(([env, count]) => (
          <div
            key={env}
            className={`${colors[env] ?? 'bg-gray-400'}`}
            style={{ width: `${(count / total) * 100}%` }}
            title={`${env}: ${count} (${Math.round((count / total) * 100)}%)`}
          />
        ))}
      </div>
      <div className="flex gap-4 text-xs">
        {Object.entries(data).map(([env, count]) => (
          <div key={env} className="flex items-center gap-1">
            <div className={`h-2 w-2 rounded-full ${colors[env] ?? 'bg-gray-400'}`} />
            <span className="capitalize">{env}</span>
            <span className="text-gray-400">({count})</span>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * ComplianceReportView component.
 */
export function ComplianceReportView({ report, className = '' }: ComplianceReportViewProps) {
  const { summary, violations = [] } = report;

  // Calculate success rate
  const successRate = useMemo(() => {
    if (summary.totalWorkflows === 0) return 0;
    return Math.round((summary.completedWorkflows / summary.totalWorkflows) * 100);
  }, [summary]);

  // Group violations by severity
  const violationsBySeverity = useMemo(() => {
    const groups: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
    violations.forEach((v) => {
      const severity = v.severity ?? 'low';
      groups[severity]++;
    });
    return groups;
  }, [violations]);

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="border-b border-gray-200 pb-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-gray-900">Compliance Report</h2>
            <p className="text-sm text-gray-500">
              {formatDate(report.period.startDate)} — {formatDate(report.period.endDate)}
            </p>
          </div>
          <div className="text-right text-sm text-gray-500">
            <div>Generated: {new Date(report.generatedAt).toLocaleString()}</div>
            {report.metadata?.environment && (
              <div className="capitalize">Environment: {report.metadata.environment}</div>
            )}
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <SummaryCard
          label="Total Workflows"
          value={summary.totalWorkflows}
        />
        <SummaryCard
          label="Completed"
          value={summary.completedWorkflows}
          subValue={`${successRate}% success rate`}
          colorClass="text-green-600"
        />
        <SummaryCard
          label="Failed"
          value={summary.failedWorkflows}
          colorClass={summary.failedWorkflows > 0 ? 'text-red-600' : 'text-gray-900'}
        />
        <SummaryCard
          label="Approvals"
          value={summary.totalApprovals}
        />
        <SummaryCard
          label="Avg Approval Time"
          value={formatDuration(summary.averageApprovalTime)}
        />
      </div>

      {/* Environment Distribution */}
      {summary.byEnvironment && Object.keys(summary.byEnvironment).length > 0 && (
        <div className="rounded-lg border border-gray-200 bg-white p-4">
          <EnvironmentDistribution data={summary.byEnvironment} />
        </div>
      )}

      {/* Violations Section */}
      <div className="rounded-lg border border-gray-200 bg-white">
        <div className="border-b border-gray-200 px-4 py-3">
          <div className="flex items-center justify-between">
            <h3 className="font-medium text-gray-900">
              Violations ({violations.length})
            </h3>
            {violations.length > 0 && (
              <div className="flex gap-2 text-xs">
                {violationsBySeverity.critical > 0 && (
                  <span className="rounded bg-red-100 px-2 py-0.5 text-red-800">
                    {violationsBySeverity.critical} Critical
                  </span>
                )}
                {violationsBySeverity.high > 0 && (
                  <span className="rounded bg-orange-100 px-2 py-0.5 text-orange-800">
                    {violationsBySeverity.high} High
                  </span>
                )}
                {violationsBySeverity.medium > 0 && (
                  <span className="rounded bg-yellow-100 px-2 py-0.5 text-yellow-800">
                    {violationsBySeverity.medium} Medium
                  </span>
                )}
                {violationsBySeverity.low > 0 && (
                  <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-800">
                    {violationsBySeverity.low} Low
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {violations.length === 0 ? (
          <div className="p-8 text-center text-gray-500">
            <div className="text-4xl mb-2">✅</div>
            <p>No violations detected during this period.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                    Severity
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                    Violation
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                    Workflow
                  </th>
                  <th className="px-4 py-2 text-left text-xs font-medium uppercase text-gray-500">
                    Date
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 bg-white">
                {violations.map((violation, index) => (
                  <ViolationRow
                    key={`${violation.workflowId}-${violation.type}-${index}`}
                    violation={violation}
                  />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
