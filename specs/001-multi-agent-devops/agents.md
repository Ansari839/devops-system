# Agent Specifications: Agentic DevOps System

**Branch**: `001-multi-agent-devops` | **Date**: 2025-12-25

## Overview

This document defines the 7 specialized agents in the Multi-Agent DevOps Orchestration system. Each agent is a subagent with specific responsibilities, capabilities, and interfaces.

---

## Agent Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        ORCHESTRATOR                              │
│  (Central Hub - Routes all messages, enforces approval gates)   │
└─────────────────────────────────────────────────────────────────┘
         │           │           │           │           │
         ▼           ▼           ▼           ▼           ▼
    ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐
    │ BUILDER │ │DEPLOYER │ │VALIDATOR│ │ MONITOR │ │ AUDITOR │
    └─────────┘ └─────────┘ └─────────┘ └─────────┘ └─────────┘
         │           │           │           │           │
         └───────────┴───────────┴───────────┴───────────┘
                                 │
                                 ▼
                          ┌──────────┐
                          │ NOTIFIER │
                          └──────────┘
```

---

## 1. Orchestrator Agent

**Type**: Core (Mandatory)
**Responsibility**: Central workflow coordination, message routing, approval gate enforcement

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `workflow.create` | Initialize new workflow with task sequence |
| `workflow.start` | Begin workflow execution |
| `workflow.pause` | Pause workflow at approval gate or error |
| `workflow.resume` | Resume paused workflow after approval |
| `workflow.abort` | Terminate workflow with reason |
| `task.assign` | Assign task to appropriate agent |
| `task.route` | Forward task results between agents |
| `approval.request` | Create approval gate and wait |
| `approval.process` | Handle approval decision |

### Interface

```typescript
interface OrchestratorAgent {
  id: 'orchestrator';
  type: 'orchestrator';

  // Workflow management
  createWorkflow(definition: WorkflowDefinition): Promise<Workflow>;
  startWorkflow(workflowId: string): Promise<void>;
  pauseWorkflow(workflowId: string, reason: string): Promise<void>;
  resumeWorkflow(workflowId: string, approvalId: string): Promise<void>;
  abortWorkflow(workflowId: string, reason: string): Promise<void>;

  // Task coordination
  assignTask(task: Task): Promise<void>;
  routeTaskResult(taskId: string, result: TaskResult): Promise<void>;

  // Approval gates
  requestApproval(gate: ApprovalGate): Promise<Approval>;
  processApproval(approvalId: string, decision: ApprovalDecision): Promise<void>;

  // Message routing
  routeMessage(message: AgentMessage): Promise<void>;
}
```

### Configuration

```typescript
interface OrchestratorConfig {
  maxConcurrentWorkflows: number;      // Default: 10 (SC-016)
  approvalTimeoutSeconds: number;       // Default: 86400 (24h)
  taskAssignmentTimeoutMs: number;      // Default: 5000
  heartbeatIntervalMs: number;          // Default: 10000
  stateFilePath: string;                // Default: '.devops/state.json'
}
```

---

## 2. Builder Agent

**Type**: Optional
**Responsibility**: Docker image builds and registry operations

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `build_image` | Build Docker image from Dockerfile |
| `push_image` | Push image to container registry |
| `tag_image` | Tag existing image |
| `inspect_image` | Get image metadata |

### Interface

```typescript
interface BuilderAgent {
  id: string;
  type: 'builder';

  // Build operations
  buildImage(params: BuildImageParams): Promise<BuildReport>;
  pushImage(params: PushImageParams): Promise<PushReport>;
  tagImage(params: TagImageParams): Promise<TagReport>;
  inspectImage(imageRef: string): Promise<ImageInfo>;
}

interface BuildImageParams {
  context: string;              // Path to build context or tar
  dockerfile?: string;          // Dockerfile path (default: Dockerfile)
  tag: string;                  // Image tag (e.g., 'myapp:v1.0')
  buildArgs?: Record<string, string>;
  noCache?: boolean;
  labels?: Record<string, string>;
}

interface BuildReport extends Report {
  outputs: {
    imageId: string;
    digest: string;
    tags: string[];
    buildLogs: string[];
    size: number;
  };
}
```

### Tools Used

- **Dockerode**: Docker Engine API interactions
- **Socket**: `/var/run/docker.sock` (sandboxed)

---

## 3. Deployer Agent

**Type**: Optional
**Responsibility**: Infrastructure and application deployments

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `terraform_plan` | Generate Terraform execution plan |
| `terraform_apply` | Apply Terraform changes |
| `terraform_destroy` | Destroy Terraform resources (requires approval) |
| `kubectl_apply` | Apply Kubernetes manifests |
| `kubectl_rollout` | Manage deployment rollouts |
| `rollback` | Rollback to previous deployment |

### Interface

```typescript
interface DeployerAgent {
  id: string;
  type: 'deployer';

  // Terraform operations
  terraformPlan(params: TerraformParams): Promise<TerraformPlanReport>;
  terraformApply(params: TerraformParams): Promise<TerraformApplyReport>;
  terraformDestroy(params: TerraformParams): Promise<TerraformDestroyReport>;

  // Kubernetes operations
  kubectlApply(params: KubectlParams): Promise<KubectlReport>;
  kubectlRollout(params: RolloutParams): Promise<RolloutReport>;
  rollback(params: RollbackParams): Promise<RollbackReport>;
}

interface TerraformParams {
  workingDir: string;
  varFile?: string;
  vars?: Record<string, string>;
  targets?: string[];
  autoApprove?: boolean;        // Only for non-production
}

interface KubectlParams {
  manifests: string[];          // Paths to YAML files
  namespace?: string;
  context?: string;             // Kubernetes context
  dryRun?: boolean;
}
```

### Approval Requirements

| Task | Environment | Required Role |
|------|-------------|---------------|
| `terraform_apply` | production | orchestrator_approver |
| `terraform_apply` | staging/sandbox | operator |
| `terraform_destroy` | any | orchestrator_approver |
| `kubectl_apply` | production | orchestrator_approver |
| `kubectl_apply` | staging/sandbox | operator |

---

## 4. Validator Agent

**Type**: Core (Mandatory)
**Responsibility**: Schema validation for reports and state

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `validate_report` | Validate agent report against schema |
| `validate_state` | Validate state.json against schema |
| `validate_workflow` | Validate workflow definition |
| `validate_contract` | Validate API contract compliance |

### Interface

```typescript
interface ValidatorAgent {
  id: string;
  type: 'validator';

  // Validation operations
  validateReport(report: unknown): Promise<ValidationResult>;
  validateState(state: unknown): Promise<ValidationResult>;
  validateWorkflow(workflow: unknown): Promise<ValidationResult>;
  validateContract(request: unknown, schema: string): Promise<ValidationResult>;
}

interface ValidationResult {
  valid: boolean;
  errors: ValidationError[] | null;
  warnings: ValidationWarning[];
  schemaVersion: string;
}

interface ValidationError {
  path: string;                 // JSON path to error
  message: string;
  keyword: string;              // JSON Schema keyword that failed
  params: Record<string, unknown>;
}
```

### Schemas Managed

- `.devops/schemas/state.schema.json`
- `.devops/schemas/report.schema.json`
- `specs/*/contracts/openapi.yaml`
- `specs/*/contracts/events.schema.json`

---

## 5. Monitor Agent

**Type**: Optional
**Responsibility**: Metrics collection and health checking

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `configure_scrape` | Configure Prometheus scrape targets |
| `check_health` | Check application health endpoints |
| `collect_metrics` | Collect current metrics snapshot |
| `check_alerts` | Check if any alerts are firing |

### Interface

```typescript
interface MonitorAgent {
  id: string;
  type: 'monitor';

  // Monitoring operations
  configureScrape(params: ScrapeConfig): Promise<ScrapeReport>;
  checkHealth(params: HealthCheckParams): Promise<HealthReport>;
  collectMetrics(params: MetricsParams): Promise<MetricsReport>;
  checkAlerts(params: AlertParams): Promise<AlertReport>;
}

interface HealthCheckParams {
  endpoints: HealthEndpoint[];
  timeout: number;
  retries: number;
}

interface HealthEndpoint {
  name: string;
  url: string;
  expectedStatus: number;
  expectedBody?: string;
}

interface HealthReport extends Report {
  outputs: {
    healthy: boolean;
    endpoints: EndpointResult[];
    summary: {
      total: number;
      healthy: number;
      unhealthy: number;
    };
  };
}
```

### Integrations

- **Prometheus**: Metrics scraping and alerting
- **Grafana**: Dashboard queries (read-only)

---

## 6. Auditor Agent

**Type**: Core (Mandatory)
**Responsibility**: Audit trail aggregation and compliance reporting

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `aggregate_logs` | Collect logs from all agents |
| `generate_report` | Generate compliance report |
| `trace_workflow` | Reconstruct workflow decision chain |
| `export_audit` | Export audit data for archival |

### Interface

```typescript
interface AuditorAgent {
  id: string;
  type: 'auditor';

  // Audit operations
  aggregateLogs(params: LogAggregateParams): Promise<LogReport>;
  generateReport(params: ComplianceParams): Promise<ComplianceReport>;
  traceWorkflow(workflowId: string): Promise<WorkflowTrace>;
  exportAudit(params: ExportParams): Promise<ExportReport>;
}

interface WorkflowTrace {
  workflowId: string;
  timeline: TraceEvent[];
  approvals: ApprovalRecord[];
  tasks: TaskRecord[];
  totalDuration: number;
}

interface TraceEvent {
  timestamp: string;
  type: string;
  actor: string;
  action: string;
  details: Record<string, unknown>;
}

interface ComplianceReport extends Report {
  outputs: {
    period: { start: string; end: string };
    summary: {
      totalWorkflows: number;
      completedWorkflows: number;
      failedWorkflows: number;
      totalApprovals: number;
      averageApprovalTimeMs: number;
    };
    violations: Violation[];
    recommendations: string[];
  };
}
```

### Retention Policy

| Storage | Duration | Purpose |
|---------|----------|---------|
| Hot (ELK) | 90 days | Immediate queries |
| Cold (Archive) | 1 year | Compliance retention |

---

## 7. Notifier Agent

**Type**: Optional
**Responsibility**: Notifications and alert delivery

### Capabilities

| Task Type | Description |
|-----------|-------------|
| `send_approval_request` | Notify approvers of pending gate |
| `send_alert` | Send alert notification |
| `send_completion` | Notify workflow completion |
| `send_error` | Notify workflow error/pause |

### Interface

```typescript
interface NotifierAgent {
  id: string;
  type: 'notifier';

  // Notification operations
  sendApprovalRequest(params: ApprovalNotifyParams): Promise<NotifyReport>;
  sendAlert(params: AlertNotifyParams): Promise<NotifyReport>;
  sendCompletion(params: CompletionNotifyParams): Promise<NotifyReport>;
  sendError(params: ErrorNotifyParams): Promise<NotifyReport>;
}

interface ApprovalNotifyParams {
  approvalId: string;
  workflowId: string;
  taskId: string;
  gateType: ApprovalGateType;
  requiredRole: HumanRole;
  context: Record<string, unknown>;
  channels: NotificationChannel[];
}

type NotificationChannel =
  | { type: 'email'; recipients: string[] }
  | { type: 'slack'; channel: string; webhook?: string }
  | { type: 'webhook'; url: string; headers?: Record<string, string> }
  | { type: 'dashboard'; priority: 'low' | 'medium' | 'high' };
```

### SLA Requirements

| Notification Type | Delivery SLA |
|-------------------|--------------|
| Approval request | < 30 seconds (SC-015) |
| Error alert | < 30 seconds |
| Completion notice | < 60 seconds |

---

## Agent Lifecycle

### Registration

```typescript
// Agent registers with Orchestrator on startup
await orchestrator.registerAgent({
  id: agentId,
  type: 'builder',
  version: '1.0.0',
  capabilities: ['build_image', 'push_image', 'tag_image'],
  config: builderConfig
});
```

### Heartbeat

```typescript
// Agents send heartbeat every 10 seconds
setInterval(async () => {
  await orchestrator.heartbeat({
    agentId,
    status: currentStatus,
    currentTaskId: activeTask?.id,
    metrics: { cpuPercent, memoryMb }
  });
}, 10000);
```

### Task Execution Flow

```
1. Orchestrator assigns task → Agent receives task.assigned event
2. Agent starts execution → Agent sends task.started event
3. Agent reports progress → Agent sends task.progress events
4. Agent completes → Agent sends task.completed with Report
5. Validator validates → Validator sends validation result
6. Orchestrator proceeds → Next task or approval gate
```

---

## Agent Development Guide

### Creating a New Agent

```typescript
import { BaseAgent, AgentConfig } from '@devops/core';

export class CustomAgent extends BaseAgent {
  constructor(config: AgentConfig) {
    super('custom', config);
  }

  async handleTask(task: Task): Promise<Report> {
    this.emit('task.started', { taskId: task.id });

    try {
      const result = await this.executeTask(task);
      return this.createReport(task, 'success', result);
    } catch (error) {
      return this.createReport(task, 'failure', null, error);
    }
  }

  private async executeTask(task: Task): Promise<unknown> {
    switch (task.type) {
      case 'custom_action':
        return this.customAction(task.inputs);
      default:
        throw new Error(`Unknown task type: ${task.type}`);
    }
  }
}
```

### Testing Agents

```typescript
import { MockOrchestrator, createTestTask } from '@devops/testing';

describe('BuilderAgent', () => {
  let agent: BuilderAgent;
  let orchestrator: MockOrchestrator;

  beforeEach(() => {
    orchestrator = new MockOrchestrator();
    agent = new BuilderAgent({ orchestrator });
  });

  it('builds image from Dockerfile', async () => {
    const task = createTestTask('build_image', {
      context: './fixtures/simple-app',
      tag: 'test:latest'
    });

    const report = await agent.handleTask(task);

    expect(report.status).toBe('success');
    expect(report.outputs.imageId).toBeDefined();
  });
});
```
