/**
 * Task type definitions for the DevOps orchestration system.
 * Based on data-model.md specifications.
 */

/** Agent types available in the system */
export type AgentType =
  | 'orchestrator'
  | 'builder'
  | 'deployer'
  | 'validator'
  | 'monitor'
  | 'auditor'
  | 'notifier';

/** Task types available for agents to execute */
export type TaskType =
  // Builder tasks
  | 'build_image'
  | 'push_image'
  | 'tag_image'
  // Deployer tasks
  | 'terraform_plan'
  | 'terraform_apply'
  | 'kubectl_apply'
  | 'rollback'
  // Validator tasks
  | 'validate_report'
  | 'validate_state'
  | 'validate_contract'
  // Monitor tasks
  | 'configure_scrape'
  | 'check_health'
  | 'collect_metrics'
  | 'check_alerts'
  // Auditor tasks
  | 'aggregate_logs'
  | 'generate_report'
  | 'trace_workflow'
  // Notifier tasks
  | 'send_approval_request'
  | 'send_alert'
  | 'send_completion';

/** Current task execution status */
export type TaskStatus =
  | 'pending' // Queued, not yet started
  | 'waiting' // Waiting for approval
  | 'running' // Currently executing
  | 'success' // Completed successfully
  | 'failure' // Failed (may be retryable)
  | 'skipped'; // Skipped due to workflow abort

/** Input parameters for a task */
export interface TaskInputs {
  /** Generic input parameters - structure depends on TaskType */
  [key: string]: unknown;
}

/** Output data from task execution */
export interface TaskOutputs {
  /** Generic output data - structure depends on TaskType */
  [key: string]: unknown;
}

/**
 * An individual unit of work assigned to an agent.
 */
export interface Task {
  /** Unique task identifier (UUID v4) */
  id: string;

  /** Reference to parent workflow */
  workflowId: string;

  /** Agent type responsible for this task */
  agent: AgentType;

  /** Task type/action to perform */
  type: TaskType;

  /** Current task status */
  status: TaskStatus;

  /** Input parameters for the task */
  inputs: TaskInputs;

  /** Output data from task execution (null until completed) */
  outputs: TaskOutputs | null;

  /** Whether this task requires approval before execution */
  requiresApproval: boolean;

  /** Approval ID if approval was required */
  approvalId: string | null;

  /** ISO 8601 timestamp when task was created */
  createdAt: string;

  /** ISO 8601 timestamp when task started executing */
  startedAt: string | null;

  /** ISO 8601 timestamp when task completed */
  completedAt: string | null;

  /** Duration in milliseconds */
  durationMs: number | null;

  /** Retry count for transient failures */
  retryCount: number;

  /** Maximum retries allowed */
  maxRetries: number;
}
