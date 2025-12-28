/**
 * Workflow State Machine
 *
 * Manages workflow state transitions with validation.
 */

import type { WorkflowStatus, Workflow, WorkflowError } from '@devops/core';

/** Valid state transitions */
const VALID_TRANSITIONS: Record<WorkflowStatus, WorkflowStatus[]> = {
  pending: ['running', 'aborted'],
  running: ['paused', 'completed', 'failed', 'aborted'],
  paused: ['running', 'aborted'],
  completed: [],
  failed: [],
  aborted: [],
};

/** Terminal states that cannot be exited */
const TERMINAL_STATES: WorkflowStatus[] = ['completed', 'failed', 'aborted'];

/** State transition result */
export interface TransitionResult {
  success: boolean;
  previousStatus: WorkflowStatus;
  newStatus: WorkflowStatus;
  error?: string;
}

/**
 * Check if a state transition is valid.
 */
export function isValidTransition(from: WorkflowStatus, to: WorkflowStatus): boolean {
  return VALID_TRANSITIONS[from].includes(to);
}

/**
 * Check if a status is terminal.
 */
export function isTerminalState(status: WorkflowStatus): boolean {
  return TERMINAL_STATES.includes(status);
}

/**
 * Transition a workflow to a new state.
 */
export function transitionWorkflow(
  workflow: Workflow,
  newStatus: WorkflowStatus,
  options: {
    error?: WorkflowError;
    currentTask?: string | null;
  } = {}
): TransitionResult {
  const previousStatus = workflow.status;

  // Check if transition is valid
  if (!isValidTransition(previousStatus, newStatus)) {
    return {
      success: false,
      previousStatus,
      newStatus,
      error: `Invalid transition from '${previousStatus}' to '${newStatus}'`,
    };
  }

  // Apply transition
  workflow.status = newStatus;

  // Handle specific transitions
  switch (newStatus) {
    case 'running':
      if (options.currentTask !== undefined) {
        workflow.currentTask = options.currentTask;
      }
      break;

    case 'paused':
      // Keep currentTask to know where to resume
      if (options.error) {
        workflow.error = options.error;
      }
      break;

    case 'completed':
      workflow.currentTask = null;
      workflow.completedAt = new Date().toISOString();
      break;

    case 'failed':
      workflow.currentTask = null;
      workflow.completedAt = new Date().toISOString();
      if (options.error) {
        workflow.error = options.error;
      }
      break;

    case 'aborted':
      workflow.currentTask = null;
      workflow.completedAt = new Date().toISOString();
      break;
  }

  return {
    success: true,
    previousStatus,
    newStatus,
  };
}

/**
 * Start a pending workflow.
 */
export function startWorkflow(workflow: Workflow, firstTaskId: string): TransitionResult {
  if (workflow.status !== 'pending') {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'running',
      error: `Cannot start workflow in '${workflow.status}' state`,
    };
  }

  return transitionWorkflow(workflow, 'running', { currentTask: firstTaskId });
}

/**
 * Pause a running workflow.
 */
export function pauseWorkflow(workflow: Workflow, error?: WorkflowError): TransitionResult {
  if (workflow.status !== 'running') {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'paused',
      error: `Cannot pause workflow in '${workflow.status}' state`,
    };
  }

  return transitionWorkflow(workflow, 'paused', { error });
}

/**
 * Resume a paused workflow.
 */
export function resumeWorkflow(workflow: Workflow, taskId?: string): TransitionResult {
  if (workflow.status !== 'paused') {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'running',
      error: `Cannot resume workflow in '${workflow.status}' state`,
    };
  }

  // Clear error on resume
  workflow.error = null;

  const currentTask = taskId ?? workflow.currentTask;
  return transitionWorkflow(workflow, 'running', { currentTask });
}

/**
 * Complete a workflow successfully.
 */
export function completeWorkflow(workflow: Workflow): TransitionResult {
  if (workflow.status !== 'running') {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'completed',
      error: `Cannot complete workflow in '${workflow.status}' state`,
    };
  }

  return transitionWorkflow(workflow, 'completed');
}

/**
 * Fail a workflow.
 */
export function failWorkflow(workflow: Workflow, error: WorkflowError): TransitionResult {
  if (isTerminalState(workflow.status)) {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'failed',
      error: `Cannot fail workflow in terminal '${workflow.status}' state`,
    };
  }

  return transitionWorkflow(workflow, 'failed', { error });
}

/**
 * Abort a workflow.
 */
export function abortWorkflow(workflow: Workflow): TransitionResult {
  if (isTerminalState(workflow.status)) {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'aborted',
      error: `Cannot abort workflow in terminal '${workflow.status}' state`,
    };
  }

  return transitionWorkflow(workflow, 'aborted');
}

/**
 * Get available transitions from current state.
 */
export function getAvailableTransitions(status: WorkflowStatus): WorkflowStatus[] {
  return VALID_TRANSITIONS[status];
}

/**
 * T060: Pause workflow due to error with context preservation.
 */
export function pauseWorkflowOnError(
  workflow: Workflow,
  error: WorkflowError,
  options: {
    preserveCurrentTask?: boolean;
  } = {}
): TransitionResult {
  const { preserveCurrentTask = true } = options;

  // Can pause from running state on error
  if (workflow.status !== 'running') {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'paused',
      error: `Cannot pause workflow in '${workflow.status}' state`,
    };
  }

  // Preserve current task for resume
  const currentTask = preserveCurrentTask ? workflow.currentTask : null;

  return transitionWorkflow(workflow, 'paused', { error, currentTask });
}

/**
 * Check if a workflow can be resumed.
 */
export function canResumeWorkflow(workflow: Workflow): {
  canResume: boolean;
  reason?: string;
} {
  // Must be in paused state
  if (workflow.status !== 'paused') {
    return {
      canResume: false,
      reason: `Workflow is in '${workflow.status}' state, not 'paused'`,
    };
  }

  // If there's an error, check if it's recoverable
  if (workflow.error && !workflow.error.recoverable) {
    return {
      canResume: false,
      reason: `Error is not recoverable: ${workflow.error.message}`,
    };
  }

  return { canResume: true };
}

/**
 * Resume workflow after error resolution.
 */
export function resumeWorkflowAfterError(
  workflow: Workflow,
  options: {
    clearError?: boolean;
    resetTask?: boolean;
    taskId?: string;
  } = {}
): TransitionResult {
  const { clearError = true, resetTask = false, taskId } = options;

  // Check if workflow can be resumed
  const resumeCheck = canResumeWorkflow(workflow);
  if (!resumeCheck.canResume) {
    return {
      success: false,
      previousStatus: workflow.status,
      newStatus: 'running',
      error: resumeCheck.reason,
    };
  }

  // Clear error if requested
  if (clearError) {
    workflow.error = null;
  }

  // Determine task to resume from
  const currentTask = taskId ?? workflow.currentTask;

  return transitionWorkflow(workflow, 'running', { currentTask });
}

/**
 * Check if workflow is in an error state.
 */
export function isInErrorState(workflow: Workflow): boolean {
  return workflow.status === 'paused' && workflow.error !== null;
}

/**
 * Get error details from workflow.
 */
export function getWorkflowError(workflow: Workflow): WorkflowError | null {
  return workflow.error;
}

/**
 * Check if error is recoverable.
 */
export function isRecoverableError(workflow: Workflow): boolean {
  if (!workflow.error) {
    return false;
  }
  return workflow.error.recoverable;
}
