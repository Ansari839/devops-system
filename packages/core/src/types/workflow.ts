/**
 * Workflow type definitions for the DevOps orchestration system.
 * Based on data-model.md specifications.
 */

/** Current workflow execution status */
export type WorkflowStatus =
  | 'pending' // Created, not yet started
  | 'running' // Actively executing tasks
  | 'paused' // Waiting for approval or error resolution
  | 'completed' // All tasks finished successfully
  | 'failed' // Terminated due to unrecoverable error
  | 'aborted'; // Manually aborted by operator

/** Target deployment environment */
export type Environment = 'sandbox' | 'staging' | 'production';

/** Error information when workflow fails */
export interface WorkflowError {
  /** Error code for categorization */
  code: string;
  /** Human-readable error message */
  message: string;
  /** ID of the task that caused the error */
  taskId: string;
  /** ISO 8601 timestamp when error occurred */
  timestamp: string;
  /** Whether this error can be recovered from */
  recoverable: boolean;
}

/**
 * Represents a complete DevOps operation from initiation to completion.
 */
export interface Workflow {
  /** Unique workflow identifier (UUID v4) */
  id: string;

  /** Human-readable workflow name */
  name: string;

  /** Current workflow status */
  status: WorkflowStatus;

  /** Environment target (sandbox, staging, production) */
  environment: Environment;

  /** Ordered list of task IDs */
  tasks: string[];

  /** List of approval IDs associated with this workflow */
  approvals: string[];

  /** ID of the currently executing task (null if paused/completed) */
  currentTask: string | null;

  /** User who initiated the workflow */
  initiatedBy: string;

  /** ISO 8601 timestamp when workflow started */
  startedAt: string;

  /** ISO 8601 timestamp when workflow completed (null if running) */
  completedAt: string | null;

  /** Error information if workflow failed */
  error: WorkflowError | null;

  /** Git branch associated with this workflow */
  branch: string;

  /** Additional workflow metadata */
  metadata: Record<string, unknown>;
}

/** Request payload for creating a new workflow */
export interface CreateWorkflowRequest {
  /** Human-readable workflow name */
  name: string;
  /** Target deployment environment */
  environment: Environment;
  /** Task definitions to include in workflow */
  tasks: TaskDefinitionInput[];
  /** Optional git branch */
  branch?: string;
  /** Optional metadata */
  metadata?: Record<string, unknown>;
}

/** Minimal task definition for workflow creation */
export interface TaskDefinitionInput {
  /** Agent type to execute the task */
  agent: string;
  /** Task type/action */
  type: string;
  /** Input parameters */
  inputs: Record<string, unknown>;
  /** Whether this task requires approval */
  requiresApproval?: boolean;
}
