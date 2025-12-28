/**
 * Validator Agent
 *
 * T070: Agent responsible for validating reports and state.
 */

import type { AgentType, Task, Report } from '@devops/core';
import {
  BaseAgent,
  type TaskContext,
  type TaskResult,
  getLogger,
} from '@devops/core';
import { getReportValidator, ReportValidator } from './report-validator.js';
import { getStateValidator, StateValidator } from './state-validator.js';
import { getContractValidator, ContractValidator } from './contract-validator.js';
import type { ValidationResult } from './error-formatter.js';

const logger = getLogger().child({ component: 'ValidatorAgent' });

/** Validation task types */
export type ValidatorTaskType = 'validate_report' | 'validate_state';

/** Validation task inputs */
export interface ValidateReportInputs {
  report: Report;
  fullValidation?: boolean;
}

export interface ValidateStateInputs {
  state: unknown;
  fullValidation?: boolean;
}

/**
 * ValidatorAgent - validates agent reports and system state.
 */
export class ValidatorAgent extends BaseAgent {
  readonly type: AgentType = 'validator';

  private reportValidator: ReportValidator;
  private stateValidator: StateValidator;
  private contractValidator: ContractValidator;

  constructor() {
    super({
      taskTimeoutMs: 30000, // 30 seconds for validation
      maxConcurrency: 5,
    });

    this.reportValidator = getReportValidator();
    this.stateValidator = getStateValidator();
    this.contractValidator = getContractValidator();
  }

  /**
   * Initialize the validator agent.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Validator Agent');
    logger.info('Validator Agent initialized');
  }

  /**
   * Stop the validator agent.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Validator Agent');
    logger.info('Validator Agent stopped');
  }

  /**
   * Execute a validation task.
   */
  protected async execute(context: TaskContext): Promise<TaskResult> {
    const { task } = context;
    const taskType = task.type as ValidatorTaskType;

    logger.debug({ taskId: task.id, taskType }, 'Executing validation task');

    switch (taskType) {
      case 'validate_report':
        return this.validateReport(task.inputs as ValidateReportInputs);

      case 'validate_state':
        return this.validateState(task.inputs as ValidateStateInputs);

      default:
        return {
          status: 'failure',
          outputs: {
            error: `Unknown validation task type: ${taskType}`,
          },
        };
    }
  }

  /**
   * Validate an agent report.
   */
  private async validateReport(inputs: ValidateReportInputs): Promise<TaskResult> {
    const { report, fullValidation = true } = inputs;

    logger.debug({ taskId: report.taskId }, 'Validating report');

    try {
      let result: ValidationResult;

      if (fullValidation) {
        result = this.reportValidator.validateFull(report);
      } else {
        result = this.reportValidator.validateReport(report);
      }

      if (result.valid) {
        logger.info({ taskId: report.taskId }, 'Report validation passed');
        return {
          status: 'success',
          outputs: {
            valid: true,
            validatedAt: result.validatedAt,
          },
        };
      } else {
        logger.warn(
          { taskId: report.taskId, errorCount: result.errorCount },
          'Report validation failed'
        );
        return {
          status: 'failure',
          outputs: {
            valid: false,
            errors: result.errors,
            errorCount: result.errorCount,
            validatedAt: result.validatedAt,
          },
        };
      }
    } catch (error) {
      logger.error({ error }, 'Report validation error');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Validation error',
        },
      };
    }
  }

  /**
   * Validate system state.
   */
  private async validateState(inputs: ValidateStateInputs): Promise<TaskResult> {
    const { state, fullValidation = true } = inputs;

    logger.debug('Validating state');

    try {
      let result: ValidationResult;

      if (fullValidation) {
        result = this.stateValidator.validateFull(state);
      } else {
        result = this.stateValidator.validateState(state);
      }

      if (result.valid) {
        logger.info('State validation passed');
        return {
          status: 'success',
          outputs: {
            valid: true,
            validatedAt: result.validatedAt,
          },
        };
      } else {
        logger.warn({ errorCount: result.errorCount }, 'State validation failed');
        return {
          status: 'failure',
          outputs: {
            valid: false,
            errors: result.errors,
            errorCount: result.errorCount,
            validatedAt: result.validatedAt,
          },
        };
      }
    } catch (error) {
      logger.error({ error }, 'State validation error');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Validation error',
        },
      };
    }
  }

  /**
   * Get the report validator.
   */
  getReportValidator(): ReportValidator {
    return this.reportValidator;
  }

  /**
   * Get the state validator.
   */
  getStateValidator(): StateValidator {
    return this.stateValidator;
  }

  /**
   * Get the contract validator.
   */
  getContractValidator(): ContractValidator {
    return this.contractValidator;
  }
}

// Singleton instance
let validatorInstance: ValidatorAgent | null = null;

/**
 * Get the Validator Agent instance.
 */
export function getValidatorAgent(): ValidatorAgent {
  if (!validatorInstance) {
    validatorInstance = new ValidatorAgent();
  }
  return validatorInstance;
}
