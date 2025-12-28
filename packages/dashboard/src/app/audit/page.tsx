/**
 * Audit Log Viewer Page
 *
 * T090: Main page for viewing audit trails and compliance reports.
 */

'use client';

import { useState, useEffect } from 'react';
import { AuditTimeline, type AuditTrail } from '@/components/AuditTimeline';
import { ComplianceReportView, type ComplianceReport } from '@/components/ComplianceReportView';

/** Tab options */
type Tab = 'trails' | 'reports';

/** Workflow option for dropdown */
interface WorkflowOption {
  id: string;
  name: string;
  status: string;
  startedAt: string;
}

/**
 * Format date for input field.
 */
function formatDateForInput(date: Date): string {
  return date.toISOString().split('T')[0];
}

/**
 * AuditPage component.
 */
export default function AuditPage() {
  const [activeTab, setActiveTab] = useState<Tab>('trails');

  // Trail viewer state
  const [workflows, setWorkflows] = useState<WorkflowOption[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<string>('');
  const [trail, setTrail] = useState<AuditTrail | null>(null);
  const [trailLoading, setTrailLoading] = useState(false);
  const [trailError, setTrailError] = useState<string | null>(null);

  // Report generator state
  const [startDate, setStartDate] = useState(
    formatDateForInput(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000))
  );
  const [endDate, setEndDate] = useState(formatDateForInput(new Date()));
  const [environment, setEnvironment] = useState<string>('');
  const [report, setReport] = useState<ComplianceReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Load workflows on mount
  useEffect(() => {
    async function loadWorkflows() {
      try {
        const response = await fetch('/api/workflows?limit=100');
        if (response.ok) {
          const data = await response.json();
          setWorkflows(data.workflows ?? []);
        }
      } catch (error) {
        console.error('Failed to load workflows:', error);
      }
    }
    loadWorkflows();
  }, []);

  // Load audit trail when workflow selected
  async function loadAuditTrail(workflowId: string) {
    if (!workflowId) return;

    setTrailLoading(true);
    setTrailError(null);

    try {
      const response = await fetch(`/api/audit/workflows/${workflowId}`);
      if (!response.ok) {
        throw new Error(`Failed to load audit trail: ${response.statusText}`);
      }
      const data = await response.json();
      setTrail(data);
    } catch (error) {
      setTrailError(error instanceof Error ? error.message : 'Failed to load audit trail');
      setTrail(null);
    } finally {
      setTrailLoading(false);
    }
  }

  // Handle workflow selection
  function handleWorkflowChange(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    setSelectedWorkflowId(id);
    if (id) {
      loadAuditTrail(id);
    } else {
      setTrail(null);
    }
  }

  // Generate compliance report
  async function generateReport() {
    setReportLoading(true);
    setReportError(null);

    try {
      const body: Record<string, string> = { startDate, endDate };
      if (environment) {
        body.environment = environment;
      }

      const response = await fetch('/api/audit/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message ?? 'Failed to generate report');
      }

      const data = await response.json();
      setReport(data);
    } catch (error) {
      setReportError(error instanceof Error ? error.message : 'Failed to generate report');
      setReport(null);
    } finally {
      setReportLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-white shadow">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">
            Audit & Compliance
          </h1>
        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {/* Tab navigation */}
        <div className="mb-6 border-b border-gray-200">
          <nav className="-mb-px flex space-x-8">
            <button
              onClick={() => setActiveTab('trails')}
              className={`border-b-2 py-4 px-1 text-sm font-medium ${
                activeTab === 'trails'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
              }`}
            >
              Audit Trails
            </button>
            <button
              onClick={() => setActiveTab('reports')}
              className={`border-b-2 py-4 px-1 text-sm font-medium ${
                activeTab === 'reports'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
              }`}
            >
              Compliance Reports
            </button>
          </nav>
        </div>

        {/* Audit Trails Tab */}
        {activeTab === 'trails' && (
          <div className="space-y-6">
            {/* Workflow selector */}
            <div className="rounded-lg bg-white p-4 shadow">
              <label
                htmlFor="workflow-select"
                className="block text-sm font-medium text-gray-700"
              >
                Select Workflow
              </label>
              <select
                id="workflow-select"
                value={selectedWorkflowId}
                onChange={handleWorkflowChange}
                className="mt-1 block w-full rounded-md border-gray-300 py-2 pl-3 pr-10 text-base focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
              >
                <option value="">Choose a workflow...</option>
                {workflows.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.status}) - {new Date(w.startedAt).toLocaleDateString()}
                  </option>
                ))}
              </select>
            </div>

            {/* Trail display */}
            {trailLoading && (
              <div className="rounded-lg bg-white p-8 text-center shadow">
                <div className="animate-spin inline-block h-8 w-8 border-4 border-blue-500 border-t-transparent rounded-full" />
                <p className="mt-2 text-gray-500">Loading audit trail...</p>
              </div>
            )}

            {trailError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-red-700">
                {trailError}
              </div>
            )}

            {trail && !trailLoading && (
              <div className="rounded-lg bg-white p-6 shadow">
                <AuditTimeline trail={trail} />
              </div>
            )}

            {!selectedWorkflowId && !trailLoading && (
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-8 text-center">
                <p className="text-gray-500">
                  Select a workflow above to view its audit trail.
                </p>
              </div>
            )}
          </div>
        )}

        {/* Compliance Reports Tab */}
        {activeTab === 'reports' && (
          <div className="space-y-6">
            {/* Report generator form */}
            <div className="rounded-lg bg-white p-4 shadow">
              <h3 className="text-lg font-medium text-gray-900 mb-4">
                Generate Compliance Report
              </h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label
                    htmlFor="start-date"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Start Date
                  </label>
                  <input
                    type="date"
                    id="start-date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="end-date"
                    className="block text-sm font-medium text-gray-700"
                  >
                    End Date
                  </label>
                  <input
                    type="date"
                    id="end-date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 shadow-sm focus:border-blue-500 focus:ring-blue-500 sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="environment"
                    className="block text-sm font-medium text-gray-700"
                  >
                    Environment (optional)
                  </label>
                  <select
                    id="environment"
                    value={environment}
                    onChange={(e) => setEnvironment(e.target.value)}
                    className="mt-1 block w-full rounded-md border-gray-300 py-2 pl-3 pr-10 text-base focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
                  >
                    <option value="">All environments</option>
                    <option value="sandbox">Sandbox</option>
                    <option value="staging">Staging</option>
                    <option value="production">Production</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <button
                    onClick={generateReport}
                    disabled={reportLoading}
                    className="w-full rounded-md bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:bg-blue-300"
                  >
                    {reportLoading ? 'Generating...' : 'Generate Report'}
                  </button>
                </div>
              </div>
            </div>

            {/* Report display */}
            {reportError && (
              <div className="rounded-lg bg-red-50 border border-red-200 p-4 text-red-700">
                {reportError}
              </div>
            )}

            {report && !reportLoading && (
              <div className="rounded-lg bg-white p-6 shadow">
                <ComplianceReportView report={report} />
              </div>
            )}

            {!report && !reportLoading && !reportError && (
              <div className="rounded-lg bg-gray-50 border border-gray-200 p-8 text-center">
                <p className="text-gray-500">
                  Configure the date range above and click "Generate Report" to create a
                  compliance report.
                </p>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
