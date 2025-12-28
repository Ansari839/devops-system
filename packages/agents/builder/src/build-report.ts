/**
 * Build Report Generator
 *
 * T098: Generates standardized build reports.
 */

import { getLogger, type Report, type ReportStatus, createReport } from '@devops/core';
import type { BuildOutput } from './image-builder.js';

const logger = getLogger().child({ component: 'BuildReport' });

/** Build report outputs specific to builder */
export interface BuildReportOutputs {
  /** Built image name with tag */
  imageName?: string;
  /** Full image names including registry */
  fullImageNames?: string[];
  /** Image ID (sha256:...) */
  imageId?: string;
  /** Image digest (sha256:...) */
  imageDigest?: string;
  /** Image size in bytes */
  imageSizeBytes?: number;
  /** Number of layers */
  layers?: number;
  /** Cache hits during build */
  cacheHits?: number;
  /** Registry URL if pushed */
  registryUrl?: string;
  /** Whether image was pushed */
  pushed?: boolean;
  /** Push digest if pushed */
  pushDigest?: string;
  /** Truncated build logs */
  buildLogs?: string;
}

/** Build report inputs */
export interface BuildReportInputs {
  /** Dockerfile path */
  dockerfile?: string;
  /** Build context */
  context?: string;
  /** Requested tags */
  tags?: string[];
  /** Build arguments (keys only, no values for security) */
  buildArgKeys?: string[];
  /** Target stage */
  target?: string;
  /** Platform */
  platform?: string;
  /** Registry */
  registry?: string;
}

/** Options for generating build report */
export interface BuildReportOptions {
  /** Task ID */
  taskId: string;
  /** Original build inputs */
  inputs: BuildReportInputs;
  /** Build output */
  output: BuildOutput;
  /** Whether push was attempted */
  pushAttempted?: boolean;
  /** Push success */
  pushSuccess?: boolean;
  /** Push digest */
  pushDigest?: string;
  /** Maximum build log lines to include */
  maxLogLines?: number;
}

/**
 * Generate a build report from build output.
 */
export function generateBuildReport(options: BuildReportOptions): Report {
  const {
    taskId,
    inputs,
    output,
    pushAttempted = false,
    pushSuccess = false,
    pushDigest,
    maxLogLines = 50,
  } = options;

  // Determine status
  let status: ReportStatus = 'success';
  const errors: Array<{
    code: string;
    message: string;
    stack?: string;
    recoverable: boolean;
  }> = [];

  if (!output.success) {
    status = 'failure';
    errors.push({
      code: 'BUILD_FAILED',
      message: output.error ?? 'Build failed',
      recoverable: isRecoverableError(output.error),
    });
  } else if (pushAttempted && !pushSuccess) {
    status = 'partial';
    errors.push({
      code: 'PUSH_FAILED',
      message: 'Image built but push failed',
      recoverable: true,
    });
  }

  // Prepare outputs
  const reportOutputs: BuildReportOutputs = {
    imageName: output.imageName,
    fullImageNames: output.fullImageNames,
    imageId: output.imageId,
    imageDigest: output.imageDigest,
    imageSizeBytes: output.imageSizeBytes,
    layers: output.layers,
    cacheHits: output.cacheHits,
    pushed: pushSuccess,
    pushDigest,
    buildLogs: truncateLogs(output.buildLogs, maxLogLines),
  };

  // Calculate metrics
  const metrics = {
    cpuPercent: undefined, // Would come from actual build monitoring
    memoryMb: undefined,
    networkBytes: output.imageSizeBytes, // Approximate for push
  };

  logger.info(
    {
      taskId,
      status,
      imageName: output.imageName,
      durationMs: output.durationMs,
    },
    'Build report generated'
  );

  return createReport({
    taskId,
    agent: 'builder',
    status,
    startedAt: new Date(Date.now() - output.durationMs).toISOString(),
    completedAt: new Date().toISOString(),
    inputs,
    outputs: reportOutputs,
    errors: errors.length > 0 ? errors : undefined,
    metrics,
  });
}

/**
 * Generate a simple success report.
 */
export function generateSuccessReport(
  taskId: string,
  imageName: string,
  imageDigest: string,
  startedAt: string,
  durationMs: number
): Report {
  return createReport({
    taskId,
    agent: 'builder',
    status: 'success',
    startedAt,
    completedAt: new Date().toISOString(),
    inputs: {},
    outputs: {
      imageName,
      imageDigest,
    },
    metrics: {},
  });
}

/**
 * Generate a simple failure report.
 */
export function generateFailureReport(
  taskId: string,
  error: string,
  startedAt: string,
  recoverable: boolean = false
): Report {
  return createReport({
    taskId,
    agent: 'builder',
    status: 'failure',
    startedAt,
    completedAt: new Date().toISOString(),
    inputs: {},
    outputs: {},
    errors: [
      {
        code: 'BUILD_FAILED',
        message: error,
        recoverable,
      },
    ],
    metrics: {},
  });
}

/**
 * Truncate build logs to specified number of lines.
 */
function truncateLogs(logs: string[], maxLines: number): string {
  if (logs.length <= maxLines) {
    return logs.join('\n');
  }

  // Keep first 10 and last (maxLines - 10) lines
  const headLines = 10;
  const tailLines = maxLines - headLines;
  const skipped = logs.length - maxLines;

  const head = logs.slice(0, headLines);
  const tail = logs.slice(-tailLines);

  return [
    ...head,
    `\n... (${skipped} lines truncated) ...\n`,
    ...tail,
  ].join('\n');
}

/**
 * Determine if an error is likely recoverable.
 */
function isRecoverableError(error?: string): boolean {
  if (!error) return false;

  const recoverablePatterns = [
    /timeout/i,
    /connection refused/i,
    /network/i,
    /temporary/i,
    /rate limit/i,
    /quota/i,
    /disk space/i,
    /out of memory/i,
  ];

  return recoverablePatterns.some((pattern) => pattern.test(error));
}

/**
 * Validate a build report structure.
 */
export function validateBuildReport(report: Report): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (report.agent !== 'builder') {
    errors.push('Report agent must be "builder"');
  }

  // Success reports should have image outputs
  if (report.status === 'success') {
    const outputs = report.outputs as BuildReportOutputs;
    if (!outputs.imageName && !outputs.imageDigest) {
      errors.push('Success report should include imageName or imageDigest');
    }
  }

  // Failure reports should have errors
  if (report.status === 'failure' && (!report.errors || report.errors.length === 0)) {
    errors.push('Failure report should include at least one error');
  }

  return { valid: errors.length === 0, errors };
}
