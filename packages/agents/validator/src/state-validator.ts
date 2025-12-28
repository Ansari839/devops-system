/**
 * State Validator
 *
 * T072: Validates state.json against schema.
 */

import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import type { State, Workflow, Task, Approval } from '@devops/core';
import {
  formatAjvErrors,
  createValidationResult,
  type ValidationResult,
  type FormattedValidationError,
} from './error-formatter.js';

// State JSON Schema (simplified version - full schema in .devops/schemas/)
const stateSchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  type: 'object',
  required: ['version', 'lastUpdated', 'workflows', 'tasks', 'approvals'],
  properties: {
    version: {
      type: 'string',
      pattern: '^\\d+\\.\\d+\\.\\d+$',
    },
    lastUpdated: {
      type: 'string',
      format: 'date-time',
    },
    workflows: {
      type: 'object',
      additionalProperties: {
        type: 'object',
        required: ['id', 'name', 'status', 'environment', 'tasks', 'initiatedBy', 'startedAt'],
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string', minLength: 1 },
          status: { type: 'string', enum: ['pending', 'running', 'paused', 'completed', 'failed', 'aborted'] },
          environment: { type: 'string', enum: ['sandbox', 'staging', 'production'] },
          tasks: { type: 'array', items: { type: 'string' } },
          approvals: { type: 'array', items: { type: 'string' } },
          currentTask: { type: ['string', 'null'] },
          initiatedBy: { type: 'string' },
          startedAt: { type: 'string', format: 'date-time' },
          completedAt: { type: ['string', 'null'], format: 'date-time' },
          error: { type: ['object', 'null'] },
          branch: { type: 'string' },
          metadata: { type: 'object' },
        },
      },
    },
    tasks: {
      type: 'object',
      additionalProperties: {
        type: 'object',
        required: ['id', 'workflowId', 'agent', 'type', 'status', 'createdAt'],
        properties: {
          id: { type: 'string' },
          workflowId: { type: 'string' },
          agent: { type: 'string', enum: ['orchestrator', 'builder', 'deployer', 'validator', 'monitor', 'auditor', 'notifier'] },
          type: { type: 'string' },
          status: { type: 'string', enum: ['pending', 'waiting', 'running', 'success', 'failure', 'skipped'] },
          inputs: { type: 'object' },
          outputs: { type: ['object', 'null'] },
          requiresApproval: { type: 'boolean' },
          approvalId: { type: ['string', 'null'] },
          createdAt: { type: 'string', format: 'date-time' },
          startedAt: { type: ['string', 'null'], format: 'date-time' },
          completedAt: { type: ['string', 'null'], format: 'date-time' },
          durationMs: { type: ['integer', 'null'], minimum: 0 },
          retryCount: { type: 'integer', minimum: 0 },
          maxRetries: { type: 'integer', minimum: 0 },
        },
      },
    },
    approvals: {
      type: 'object',
      additionalProperties: {
        type: 'object',
        required: ['id', 'workflowId', 'taskId', 'gateType', 'requiredRole', 'status', 'requestedAt'],
        properties: {
          id: { type: 'string' },
          workflowId: { type: 'string' },
          taskId: { type: 'string' },
          gateType: { type: 'string' },
          requiredRole: { type: 'string' },
          status: { type: 'string', enum: ['pending', 'approved', 'rejected', 'expired'] },
          requestedAt: { type: 'string', format: 'date-time' },
          decidedBy: { type: ['string', 'null'] },
          decidedAt: { type: ['string', 'null'], format: 'date-time' },
          decision: { type: ['string', 'null'], enum: ['approve', 'reject', null] },
          comments: { type: ['string', 'null'] },
          timeoutSeconds: { type: 'integer', minimum: 0 },
          escalated: { type: 'boolean' },
        },
      },
    },
    agents: {
      type: 'object',
    },
    locks: {
      type: 'object',
    },
  },
};

/**
 * StateValidator - validates state.json against schema.
 */
export class StateValidator {
  private ajv: Ajv;
  private validate: ReturnType<Ajv['compile']>;

  constructor() {
    this.ajv = new Ajv({ allErrors: true, strict: false });
    addFormats(this.ajv);
    this.validate = this.ajv.compile(stateSchema);
  }

  /**
   * Validate state against schema.
   */
  validateState(state: unknown): ValidationResult {
    const valid = this.validate(state);

    if (valid) {
      return createValidationResult(true);
    }

    const errors = formatAjvErrors(this.validate.errors);
    return createValidationResult(false, errors);
  }

  /**
   * Validate state and throw on failure.
   */
  assertValid(state: unknown): asserts state is State {
    const result = this.validateState(state);

    if (!result.valid) {
      const errorMessages = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
      throw new Error(`State validation failed: ${errorMessages}`);
    }
  }

  /**
   * Validate referential integrity between entities.
   */
  validateReferentialIntegrity(state: State): ValidationResult {
    const errors: FormattedValidationError[] = [];

    // Check workflow-task references
    for (const [workflowId, workflow] of Object.entries(state.workflows)) {
      for (const taskId of workflow.tasks) {
        if (!state.tasks[taskId]) {
          errors.push({
            path: `/workflows/${workflowId}/tasks`,
            message: `Referenced task '${taskId}' does not exist`,
            keyword: 'reference',
          });
        }
      }

      // Check current task reference
      if (workflow.currentTask && !state.tasks[workflow.currentTask]) {
        errors.push({
          path: `/workflows/${workflowId}/currentTask`,
          message: `Referenced current task '${workflow.currentTask}' does not exist`,
          keyword: 'reference',
        });
      }

      // Check approval references
      for (const approvalId of workflow.approvals) {
        if (!state.approvals[approvalId]) {
          errors.push({
            path: `/workflows/${workflowId}/approvals`,
            message: `Referenced approval '${approvalId}' does not exist`,
            keyword: 'reference',
          });
        }
      }
    }

    // Check task-workflow back-references
    for (const [taskId, task] of Object.entries(state.tasks)) {
      if (!state.workflows[task.workflowId]) {
        errors.push({
          path: `/tasks/${taskId}/workflowId`,
          message: `Referenced workflow '${task.workflowId}' does not exist`,
          keyword: 'reference',
        });
      }

      // Check approval reference
      if (task.approvalId && !state.approvals[task.approvalId]) {
        errors.push({
          path: `/tasks/${taskId}/approvalId`,
          message: `Referenced approval '${task.approvalId}' does not exist`,
          keyword: 'reference',
        });
      }
    }

    // Check approval-workflow/task back-references
    for (const [approvalId, approval] of Object.entries(state.approvals)) {
      if (!state.workflows[approval.workflowId]) {
        errors.push({
          path: `/approvals/${approvalId}/workflowId`,
          message: `Referenced workflow '${approval.workflowId}' does not exist`,
          keyword: 'reference',
        });
      }

      if (!state.tasks[approval.taskId]) {
        errors.push({
          path: `/approvals/${approvalId}/taskId`,
          message: `Referenced task '${approval.taskId}' does not exist`,
          keyword: 'reference',
        });
      }
    }

    return createValidationResult(errors.length === 0, errors);
  }

  /**
   * Validate state consistency (status alignment, etc.).
   */
  validateConsistency(state: State): ValidationResult {
    const errors: FormattedValidationError[] = [];

    for (const [workflowId, workflow] of Object.entries(state.workflows)) {
      // Completed workflows should have completedAt
      if (['completed', 'failed', 'aborted'].includes(workflow.status) && !workflow.completedAt) {
        errors.push({
          path: `/workflows/${workflowId}/completedAt`,
          message: `${workflow.status} workflow must have completedAt timestamp`,
          keyword: 'consistency',
        });
      }

      // Failed workflows should have error
      if (workflow.status === 'failed' && !workflow.error) {
        errors.push({
          path: `/workflows/${workflowId}/error`,
          message: 'Failed workflow must have error details',
          keyword: 'consistency',
        });
      }

      // Running/paused workflows should have currentTask
      if (['running', 'paused'].includes(workflow.status) && !workflow.currentTask) {
        errors.push({
          path: `/workflows/${workflowId}/currentTask`,
          message: `${workflow.status} workflow should have currentTask`,
          keyword: 'consistency',
        });
      }
    }

    return createValidationResult(errors.length === 0, errors);
  }

  /**
   * Perform full validation including schema, references, and consistency.
   */
  validateFull(state: unknown): ValidationResult {
    // First validate schema
    const schemaResult = this.validateState(state);
    if (!schemaResult.valid) {
      return schemaResult;
    }

    const typedState = state as State;

    // Validate referential integrity
    const refResult = this.validateReferentialIntegrity(typedState);
    if (!refResult.valid) {
      return refResult;
    }

    // Validate consistency
    return this.validateConsistency(typedState);
  }
}

// Singleton instance
let stateValidatorInstance: StateValidator | null = null;

/**
 * Get the StateValidator singleton.
 */
export function getStateValidator(): StateValidator {
  if (!stateValidatorInstance) {
    stateValidatorInstance = new StateValidator();
  }
  return stateValidatorInstance;
}
