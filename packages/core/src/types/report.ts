/**
 * Report type definitions for the DevOps orchestration system.
 * Based on data-model.md specifications.
 */

import type { AgentType } from './task.js';

/** Report completion status */
export type ReportStatus = 'success' | 'failure' | 'partial' | 'skipped';

/** Error information in a report */
export interface ReportError {
  /** Error code for categorization */
  code: string;

  /** Human-readable error message */
  message: string;

  /** Stack trace if available */
  stack?: string;

  /** Whether this error is recoverable */
  recoverable: boolean;
}

/** Performance metrics collected during task execution */
export interface ReportMetrics {
  /** CPU usage percentage (0-100) */
  cpuPercent?: number;

  /** Memory usage in megabytes */
  memoryMb?: number;

  /** Network bytes transferred */
  networkBytes?: number;
}

/**
 * Structured output from an agent after task completion.
 */
export interface Report {
  /** Task ID this report belongs to */
  taskId: string;

  /** Agent that generated this report */
  agent: AgentType;

  /** Report status */
  status: ReportStatus;

  /** ISO 8601 timestamp when task started */
  startedAt: string;

  /** ISO 8601 timestamp when task completed */
  completedAt: string;

  /** Duration in milliseconds */
  durationMs: number;

  /** Input parameters that were used */
  inputs: Record<string, unknown>;

  /** Output data produced */
  outputs: Record<string, unknown>;

  /** Errors encountered (empty array if none) */
  errors: ReportError[];

  /** Performance metrics */
  metrics: ReportMetrics;

  /** Schema version for backward compatibility */
  schemaVersion: string;
}

/**
 * Creates a new report with required fields.
 */
export function createReport(params: {
  taskId: string;
  agent: AgentType;
  status: ReportStatus;
  startedAt: string;
  completedAt: string;
  inputs: Record<string, unknown>;
  outputs: Record<string, unknown>;
  errors?: ReportError[];
  metrics?: ReportMetrics;
}): Report {
  const durationMs =
    new Date(params.completedAt).getTime() - new Date(params.startedAt).getTime();

  return {
    taskId: params.taskId,
    agent: params.agent,
    status: params.status,
    startedAt: params.startedAt,
    completedAt: params.completedAt,
    durationMs,
    inputs: params.inputs,
    outputs: params.outputs,
    errors: params.errors ?? [],
    metrics: params.metrics ?? {},
    schemaVersion: '1.0.0',
  };
}
