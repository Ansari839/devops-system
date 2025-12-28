/**
 * Report Validator
 *
 * T071: Validates agent reports using AJV.
 */

import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import type { Report, ReportStatus, AgentType } from '@devops/core';
import {
  formatAjvErrors,
  createValidationResult,
  type ValidationResult,
} from './error-formatter.js';

// Report JSON Schema
const reportSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  required: [
    'taskId',
    'agent',
    'status',
    'startedAt',
    'completedAt',
    'durationMs',
    'inputs',
    'outputs',
    'errors',
    'metrics',
    'schemaVersion',
  ],
  properties: {
    taskId: {
      type: 'string',
      format: 'uuid',
    },
    agent: {
      type: 'string',
      enum: ['orchestrator', 'builder', 'deployer', 'validator', 'monitor', 'auditor', 'notifier'],
    },
    status: {
      type: 'string',
      enum: ['success', 'failure', 'partial', 'skipped'],
    },
    startedAt: {
      type: 'string',
      format: 'date-time',
    },
    completedAt: {
      type: 'string',
      format: 'date-time',
    },
    durationMs: {
      type: 'integer',
      minimum: 0,
    },
    inputs: {
      type: 'object',
    },
    outputs: {
      type: 'object',
    },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: ['code', 'message', 'recoverable'],
        properties: {
          code: { type: 'string' },
          message: { type: 'string' },
          stack: { type: 'string' },
          recoverable: { type: 'boolean' },
        },
      },
    },
    metrics: {
      type: 'object',
      properties: {
        cpuPercent: { type: 'number', minimum: 0, maximum: 100 },
        memoryMb: { type: 'number', minimum: 0 },
        networkBytes: { type: 'integer', minimum: 0 },
      },
    },
    schemaVersion: {
      type: 'string',
      pattern: '^\\d+\\.\\d+\\.\\d+$',
    },
  },
  additionalProperties: false,
};

/**
 * ReportValidator - validates agent reports against schema.
 */
export class ReportValidator {
  private ajv: Ajv;
  private validate: ReturnType<Ajv['compile']>;

  constructor() {
    this.ajv = new Ajv({ allErrors: true, strict: false });
    addFormats(this.ajv);
    this.validate = this.ajv.compile(reportSchema);
  }

  /**
   * Validate a report against the schema.
   */
  validateReport(report: unknown): ValidationResult {
    const valid = this.validate(report);

    if (valid) {
      return createValidationResult(true);
    }

    const errors = formatAjvErrors(this.validate.errors);
    return createValidationResult(false, errors);
  }

  /**
   * Validate report and throw on failure.
   */
  assertValid(report: unknown): asserts report is Report {
    const result = this.validateReport(report);

    if (!result.valid) {
      const errorMessages = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
      throw new Error(`Report validation failed: ${errorMessages}`);
    }
  }

  /**
   * Check if report status is valid.
   */
  isValidStatus(status: string): status is ReportStatus {
    return ['success', 'failure', 'partial', 'skipped'].includes(status);
  }

  /**
   * Check if agent type is valid.
   */
  isValidAgent(agent: string): agent is AgentType {
    return ['orchestrator', 'builder', 'deployer', 'validator', 'monitor', 'auditor', 'notifier'].includes(agent);
  }

  /**
   * Validate report timestamps are logical.
   */
  validateTimestamps(report: Report): ValidationResult {
    const errors = [];

    const startedAt = new Date(report.startedAt);
    const completedAt = new Date(report.completedAt);

    if (isNaN(startedAt.getTime())) {
      errors.push({
        path: '/startedAt',
        message: 'Invalid date format',
        keyword: 'format',
      });
    }

    if (isNaN(completedAt.getTime())) {
      errors.push({
        path: '/completedAt',
        message: 'Invalid date format',
        keyword: 'format',
      });
    }

    if (!isNaN(startedAt.getTime()) && !isNaN(completedAt.getTime())) {
      if (completedAt < startedAt) {
        errors.push({
          path: '/completedAt',
          message: 'completedAt must be after startedAt',
          keyword: 'custom',
        });
      }

      // Verify durationMs matches timestamps
      const expectedDuration = completedAt.getTime() - startedAt.getTime();
      const tolerance = 1000; // 1 second tolerance
      if (Math.abs(report.durationMs - expectedDuration) > tolerance) {
        errors.push({
          path: '/durationMs',
          message: `durationMs (${report.durationMs}) does not match timestamp difference (${expectedDuration})`,
          keyword: 'custom',
        });
      }
    }

    return createValidationResult(errors.length === 0, errors);
  }

  /**
   * Validate report consistency (status vs errors).
   */
  validateConsistency(report: Report): ValidationResult {
    const errors = [];

    // Success reports should not have errors
    if (report.status === 'success' && report.errors.length > 0) {
      errors.push({
        path: '/errors',
        message: 'Success report should not contain errors',
        keyword: 'custom',
      });
    }

    // Failure reports should have at least one error
    if (report.status === 'failure' && report.errors.length === 0) {
      errors.push({
        path: '/errors',
        message: 'Failure report must contain at least one error',
        keyword: 'custom',
      });
    }

    // Skipped reports should have zero duration
    if (report.status === 'skipped' && report.durationMs > 0) {
      errors.push({
        path: '/durationMs',
        message: 'Skipped report should have zero duration',
        keyword: 'custom',
      });
    }

    return createValidationResult(errors.length === 0, errors);
  }

  /**
   * Perform full validation including schema, timestamps, and consistency.
   */
  validateFull(report: unknown): ValidationResult {
    // First validate schema
    const schemaResult = this.validateReport(report);
    if (!schemaResult.valid) {
      return schemaResult;
    }

    const typedReport = report as Report;

    // Validate timestamps
    const timestampResult = this.validateTimestamps(typedReport);
    if (!timestampResult.valid) {
      return timestampResult;
    }

    // Validate consistency
    const consistencyResult = this.validateConsistency(typedReport);
    return consistencyResult;
  }
}

// Singleton instance
let reportValidatorInstance: ReportValidator | null = null;

/**
 * Get the ReportValidator singleton.
 */
export function getReportValidator(): ReportValidator {
  if (!reportValidatorInstance) {
    reportValidatorInstance = new ReportValidator();
  }
  return reportValidatorInstance;
}
