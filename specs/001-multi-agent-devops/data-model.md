# Data Model: Agentic DevOps System

**Branch**: `001-multi-agent-devops` | **Date**: 2025-12-25

## Overview

This document defines the core data entities, their relationships, and validation rules for the Multi-Agent DevOps Orchestration system.

---

## Entity Relationship Diagram

```
┌─────────────┐       ┌─────────────┐       ┌─────────────┐
│   Workflow  │──1:N──│    Task     │──1:1──│   Report    │
│             │       │             │       │             │
│ id          │       │ id          │       │ taskId      │
│ status      │       │ workflowId  │       │ agent       │
│ tasks[]     │       │ agent       │       │ status      │
│ approvals[] │       │ status      │       │ outputs     │
└─────────────┘       └─────────────┘       └─────────────┘
       │                     │
       │                     │
       │1:N                  │1:N
       ▼                     ▼
┌─────────────┐       ┌─────────────┐
│  Approval   │       │   Agent     │
│             │       │             │
│ id          │       │ id          │
│ workflowId  │       │ type        │
│ decision    │       │ status      │
│ approver    │       │ capabilities│
└─────────────┘       └─────────────┘
```

---

## Core Entities

### 1. Workflow

Represents a complete DevOps operation from initiation to completion.

```typescript
interface Workflow {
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

type WorkflowStatus =
  | 'pending'      // Created, not yet started
  | 'running'      // Actively executing tasks
  | 'paused'       // Waiting for approval or error resolution
  | 'completed'    // All tasks finished successfully
  | 'failed'       // Terminated due to unrecoverable error
  | 'aborted';     // Manually aborted by operator

type Environment = 'sandbox' | 'staging' | 'production';

interface WorkflowError {
  code: string;
  message: string;
  taskId: string;
  timestamp: string;
  recoverable: boolean;
}
```

**Validation Rules:**
- `id` must be valid UUID v4
- `status` must be one of defined WorkflowStatus values
- `startedAt` must be valid ISO 8601 datetime
- `completedAt` must be null or >= `startedAt`
- `tasks` must contain at least one task ID
- `environment: 'production'` requires at least one approval gate

---

### 2. Task

An individual unit of work assigned to an agent.

```typescript
interface Task {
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

type AgentType =
  | 'orchestrator'
  | 'builder'
  | 'deployer'
  | 'validator'
  | 'monitor'
  | 'auditor'
  | 'notifier';

type TaskType =
  // Builder tasks
  | 'build_image'
  | 'push_image'
  // Deployer tasks
  | 'terraform_plan'
  | 'terraform_apply'
  | 'kubectl_apply'
  | 'rollback'
  // Validator tasks
  | 'validate_report'
  | 'validate_state'
  // Monitor tasks
  | 'configure_scrape'
  | 'check_health'
  // Auditor tasks
  | 'aggregate_logs'
  | 'generate_report'
  // Notifier tasks
  | 'send_approval_request'
  | 'send_alert'
  | 'send_completion';

type TaskStatus =
  | 'pending'      // Queued, not yet started
  | 'waiting'      // Waiting for approval
  | 'running'      // Currently executing
  | 'success'      // Completed successfully
  | 'failure'      // Failed (may be retryable)
  | 'skipped';     // Skipped due to workflow abort

interface TaskInputs {
  /** Generic input parameters - structure depends on TaskType */
  [key: string]: unknown;
}

interface TaskOutputs {
  /** Generic output data - structure depends on TaskType */
  [key: string]: unknown;
}
```

**Validation Rules:**
- `id` must be valid UUID v4
- `workflowId` must reference an existing workflow
- `agent` must be one of defined AgentType values
- `retryCount` must be <= `maxRetries`
- `durationMs` must be null or >= 0
- `completedAt` must be null or >= `startedAt`

---

### 3. Report

Structured output from an agent after task completion.

```typescript
interface Report {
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

type ReportStatus = 'success' | 'failure' | 'partial' | 'skipped';

interface ReportError {
  /** Error code for categorization */
  code: string;

  /** Human-readable error message */
  message: string;

  /** Stack trace if available */
  stack?: string;

  /** Whether this error is recoverable */
  recoverable: boolean;
}

interface ReportMetrics {
  /** CPU usage percentage (0-100) */
  cpuPercent?: number;

  /** Memory usage in megabytes */
  memoryMb?: number;

  /** Network bytes transferred */
  networkBytes?: number;
}
```

**Validation Rules:**
- Must conform to `report.schema.json`
- `taskId` must reference an existing task
- `startedAt` and `completedAt` must be valid ISO 8601
- `durationMs` must equal difference between completedAt and startedAt
- `status: 'failure'` requires at least one error in `errors` array

---

### 4. Approval

A human decision at a workflow gate.

```typescript
interface Approval {
  /** Unique approval identifier (UUID v4) */
  id: string;

  /** Reference to parent workflow */
  workflowId: string;

  /** Reference to task requiring approval */
  taskId: string;

  /** Type of approval gate */
  gateType: ApprovalGateType;

  /** Minimum role required to approve */
  requiredRole: HumanRole;

  /** Current approval status */
  status: ApprovalStatus;

  /** ISO 8601 timestamp when approval was requested */
  requestedAt: string;

  /** User ID who made the decision (null if pending) */
  decidedBy: string | null;

  /** ISO 8601 timestamp of decision (null if pending) */
  decidedAt: string | null;

  /** Decision made */
  decision: ApprovalDecision | null;

  /** Optional comments/justification */
  comments: string | null;

  /** Timeout in seconds (0 = no timeout) */
  timeoutSeconds: number;

  /** Whether escalation notification was sent */
  escalated: boolean;
}

type ApprovalGateType =
  | 'production_deploy'
  | 'infrastructure_destroy'
  | 'secrets_rotation'
  | 'database_migration'
  | 'pr_merge'
  | 'workflow_resume';

type HumanRole =
  | 'platform_owner'
  | 'orchestrator_approver'
  | 'operator'
  | 'observer';

type ApprovalStatus = 'pending' | 'approved' | 'rejected' | 'expired';

type ApprovalDecision = 'approve' | 'reject';
```

**Validation Rules:**
- `id` must be valid UUID v4
- `workflowId` and `taskId` must reference existing entities
- `decidedBy` must be null if `status` is 'pending'
- `decidedAt` must be null if `status` is 'pending'
- `decision` must be null if `status` is 'pending'
- `requiredRole` must have sufficient authority for `gateType`

---

### 5. Agent

A specialized component responsible for a single DevOps domain.

```typescript
interface Agent {
  /** Unique agent instance identifier */
  id: string;

  /** Agent type/role */
  type: AgentType;

  /** Current agent status */
  status: AgentStatus;

  /** List of capabilities this agent provides */
  capabilities: TaskType[];

  /** Agent version */
  version: string;

  /** ISO 8601 timestamp of last heartbeat */
  lastHeartbeat: string;

  /** Current task being executed (null if idle) */
  currentTaskId: string | null;

  /** Agent configuration */
  config: AgentConfig;
}

type AgentStatus =
  | 'idle'         // Ready to accept tasks
  | 'busy'         // Executing a task
  | 'offline'      // Not responding to heartbeats
  | 'error';       // In error state

interface AgentConfig {
  /** Timeout for task execution in milliseconds */
  taskTimeoutMs: number;

  /** Maximum concurrent tasks (usually 1) */
  maxConcurrency: number;

  /** Retry policy for transient errors */
  retryPolicy: RetryPolicy;
}

interface RetryPolicy {
  /** Maximum retry attempts */
  maxRetries: number;

  /** Backoff delays in milliseconds */
  backoffMs: number[];

  /** Error codes eligible for retry */
  retryableCodes: string[];
}
```

---

### 6. State

The persistent record of all workflow and task statuses.

```typescript
interface State {
  /** Schema version for migrations */
  version: string;

  /** ISO 8601 timestamp of last update */
  lastUpdated: string;

  /** Map of workflow ID to workflow object */
  workflows: Record<string, Workflow>;

  /** Map of task ID to task object */
  tasks: Record<string, Task>;

  /** Map of approval ID to approval object */
  approvals: Record<string, Approval>;

  /** Map of agent ID to agent object */
  agents: Record<string, Agent>;

  /** Resource locks to prevent concurrent modifications */
  locks: Record<string, ResourceLock>;
}

interface ResourceLock {
  /** Resource identifier being locked */
  resourceId: string;

  /** Workflow ID holding the lock */
  heldBy: string;

  /** ISO 8601 timestamp when lock was acquired */
  acquiredAt: string;

  /** ISO 8601 timestamp when lock expires */
  expiresAt: string;
}
```

**Validation Rules:**
- Must conform to `state.schema.json`
- `version` must be valid semver
- `lastUpdated` must be valid ISO 8601
- All referenced IDs in workflows/tasks/approvals must exist

---

## State Transitions

### Workflow State Machine

```
           ┌──────────────────────────────────────┐
           │                                      │
           ▼                                      │
     ┌─────────┐    start()    ┌─────────┐       │
     │ pending │──────────────▶│ running │       │
     └─────────┘               └────┬────┘       │
                                    │            │
                    ┌───────────────┼────────────┤
                    │               │            │
                    ▼               ▼            │
              ┌─────────┐    ┌───────────┐      │
              │ paused  │    │ completed │      │
              └────┬────┘    └───────────┘      │
                   │                            │
          resume() │                            │
                   │         abort()            │
                   ├────────────────────────────┘
                   │
                   ▼
             ┌─────────┐
             │ aborted │
             └─────────┘
                   ▲
                   │ error (non-recoverable)
                   │
             ┌─────────┐
             │ failed  │
             └─────────┘
```

### Task State Machine

```
     ┌─────────┐    schedule()   ┌─────────┐
     │ pending │────────────────▶│ waiting │ (if approval required)
     └─────────┘                 └────┬────┘
           │                          │
           │ (no approval)            │ approved
           │                          │
           ▼                          ▼
     ┌─────────┐                ┌─────────┐
     │ running │◀───────────────│         │
     └────┬────┘                └─────────┘
          │
          ├──────────────────┬──────────────────┐
          │                  │                  │
          ▼                  ▼                  ▼
    ┌─────────┐        ┌─────────┐        ┌─────────┐
    │ success │        │ failure │        │ skipped │
    └─────────┘        └─────────┘        └─────────┘
```

---

## Indexes and Queries

### Primary Indexes

| Entity | Primary Key | Purpose |
|--------|-------------|---------|
| Workflow | `id` | Direct lookup |
| Task | `id` | Direct lookup |
| Approval | `id` | Direct lookup |
| Agent | `id` | Direct lookup |

### Secondary Indexes (for efficient queries)

| Entity | Index | Purpose |
|--------|-------|---------|
| Workflow | `status` | List running/paused workflows |
| Workflow | `environment` | Filter by environment |
| Task | `workflowId` | Get all tasks for workflow |
| Task | `agent` | Get tasks by agent type |
| Approval | `status` | List pending approvals |
| Approval | `workflowId` | Get approvals for workflow |

### Common Queries

```typescript
// Get all running workflows
const running = Object.values(state.workflows)
  .filter(w => w.status === 'running');

// Get pending approvals for a role
const pending = Object.values(state.approvals)
  .filter(a => a.status === 'pending' && a.requiredRole === role);

// Get task execution history for audit
const history = Object.values(state.tasks)
  .filter(t => t.workflowId === workflowId)
  .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
```

---

## Schema Files

The following JSON Schema files are referenced:

- `.devops/schemas/state.schema.json` - State validation
- `.devops/schemas/report.schema.json` - Report validation

These schemas are defined in the constitution and must be created in the `.devops/schemas/` directory.
