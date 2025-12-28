/**
 * Orchestrator Agent Package
 *
 * Central coordination agent for the DevOps orchestration system.
 */

// Main agent
export { OrchestratorAgent, getOrchestratorAgent } from './orchestrator-agent.js';

// Workflow management
export {
  WorkflowManager,
  type WorkflowCreationResult,
  type WorkflowExecutionOptions,
  type WorkflowValidationOptions,
} from './workflow-manager.js';

// Task routing
export { TaskRouter, type TaskAssignment, type TaskRoutingOptions } from './task-router.js';

// Approval management
export { ApprovalManager, type ApprovalRequestOptions, type ApprovalDecisionOptions } from './approval-manager.js';

// State machine
export {
  isValidTransition,
  isTerminalState,
  transitionWorkflow,
  startWorkflow,
  pauseWorkflow,
  pauseWorkflowOnError,
  resumeWorkflow,
  completeWorkflow,
  failWorkflow,
  abortWorkflow,
  getAvailableTransitions,
  type TransitionResult,
} from './workflow-state-machine.js';

// Validation handling
export {
  ValidationHandler,
  getValidationHandler,
  createValidationHandler,
  type ValidationFailure,
  type ValidationHandlerOptions,
} from './validation-handler.js';
