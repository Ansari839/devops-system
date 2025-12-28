# API Documentation

**Version**: 1.0.0
**Base URL**: `/api`
**Spec**: [OpenAPI Specification](../specs/001-multi-agent-devops/contracts/openapi.yaml)

## Overview

The Agentic DevOps System API provides REST endpoints for workflow management, agent coordination, approval gates, and audit trails. All endpoints follow RESTful conventions and return JSON responses.

## Authentication

All protected endpoints require authentication headers:

```http
x-user-id: <user-identifier>
x-user-role: <observer|operator|orchestrator_approver|platform_owner>
```

### Roles and Permissions

| Role | Permissions |
|------|-------------|
| `observer` | Read-only access to all resources |
| `operator` | Create/start/pause workflows, read all resources |
| `orchestrator_approver` | All operator permissions + approve/reject requests, resume workflows |
| `platform_owner` | Full administrative access |

## Endpoints

### Workflows

#### List Workflows

```http
GET /api/workflows
```

**Query Parameters:**
- `status` (optional): Filter by workflow status (`pending`, `running`, `paused`, `completed`, `failed`, `aborted`)
- `environment` (optional): Filter by environment (`sandbox`, `staging`, `production`)
- `limit` (optional): Maximum results (default: 50)
- `offset` (optional): Pagination offset (default: 0)

**Response:**
```json
{
  "workflows": [...],
  "total": 100,
  "limit": 50,
  "offset": 0
}
```

#### Create Workflow

```http
POST /api/workflows
Content-Type: application/json

{
  "name": "deploy-production",
  "environment": "production",
  "branch": "main",
  "tasks": [
    {
      "agent": "builder",
      "type": "build_image",
      "inputs": {
        "dockerfile": "./Dockerfile",
        "tag": "app:latest"
      }
    },
    {
      "agent": "deployer",
      "type": "kubectl_apply",
      "inputs": {
        "manifest": "k8s/deployment.yaml"
      },
      "requiresApproval": true
    }
  ]
}
```

**Response (201 Created):**
```json
{
  "id": "uuid",
  "name": "deploy-production",
  "status": "pending",
  "environment": "production",
  ...
}
```

#### Get Workflow

```http
GET /api/workflows/{workflowId}
```

#### Start Workflow

```http
POST /api/workflows/{workflowId}/start
```

Starts a workflow that is in `pending` status.

#### Pause Workflow

```http
POST /api/workflows/{workflowId}/pause
```

Pauses a workflow that is in `running` status.

#### Resume Workflow

```http
POST /api/workflows/{workflowId}/resume
Content-Type: application/json

{
  "comments": "Issue resolved, safe to continue"
}
```

Requires `orchestrator_approver` or higher role. Only works for `paused` workflows.

#### Abort Workflow

```http
POST /api/workflows/{workflowId}/abort
Content-Type: application/json

{
  "reason": "Deployment cancelled due to security concern"
}
```

### Tasks

#### List Tasks for Workflow

```http
GET /api/workflows/{workflowId}/tasks
```

#### Get Task

```http
GET /api/tasks/{taskId}
```

#### Get Task Report

```http
GET /api/tasks/{taskId}/report
```

Returns the agent's report for a completed task.

### Approvals

#### List Approvals

```http
GET /api/approvals?status=pending
```

#### Get Approval

```http
GET /api/approvals/{approvalId}
```

#### Make Decision

```http
POST /api/approvals/{approvalId}/decide
Content-Type: application/json

{
  "decision": "approve",
  "comments": "Reviewed and approved for production"
}
```

Requires `orchestrator_approver` or higher role.

### Agents

#### List Agents

```http
GET /api/agents
```

**Query Parameters:**
- `status` (optional): Filter by status (`idle`, `busy`, `offline`, `error`)
- `type` (optional): Filter by agent type

**Response:**
```json
{
  "agents": [...],
  "stats": {
    "total": 7,
    "idle": 5,
    "busy": 2,
    "offline": 0,
    "error": 0
  }
}
```

#### Get Agent

```http
GET /api/agents/{agentId}
```

### Audit

#### Get Audit Trail

```http
GET /api/audit/workflows/{workflowId}
```

Returns the complete audit trail for a workflow, including all events and decisions.

#### Generate Compliance Report

```http
POST /api/audit/reports
Content-Type: application/json

{
  "startDate": "2025-01-01",
  "endDate": "2025-01-31",
  "environment": "production"
}
```

### State

#### Get Current State

```http
GET /api/state
```

Returns the complete system state.

#### Stream State Updates

```http
GET /api/state/stream
Accept: text/event-stream
```

Server-Sent Events stream for real-time state updates.

## Error Responses

All errors follow this format:

```json
{
  "code": "ERROR_CODE",
  "message": "Human-readable error message",
  "details": {}
}
```

### Common Error Codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `BAD_REQUEST` | 400 | Invalid request format or parameters |
| `UNAUTHORIZED` | 401 | Missing or invalid authentication |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | State conflict (e.g., workflow already running) |
| `INTERNAL_ERROR` | 500 | Server error |

## Agent Types

| Type | Description | Capabilities |
|------|-------------|--------------|
| `orchestrator` | Central coordination | Workflow management, approval routing |
| `builder` | Container builds | `build_image`, `push_image`, `tag_image` |
| `deployer` | Infrastructure deployment | `terraform_plan`, `terraform_apply`, `kubectl_apply`, `rollback` |
| `validator` | Schema validation | `validate_report`, `validate_state`, `validate_contract` |
| `monitor` | Metrics collection | `configure_scrape`, `check_health`, `collect_metrics`, `check_alerts` |
| `auditor` | Audit trails | `aggregate_logs`, `generate_report`, `trace_workflow` |
| `notifier` | Notifications | `send_approval_request`, `send_alert`, `send_completion` |

## Workflow States

```
pending → running → completed
              ↓
           paused → running
              ↓
           aborted/failed
```

- `pending`: Created but not started
- `running`: Actively executing tasks
- `paused`: Waiting for approval or error resolution
- `completed`: All tasks finished successfully
- `failed`: Terminated due to unrecoverable error
- `aborted`: Manually terminated by operator

## Approval Gate Types

| Gate Type | Required Role | Trigger |
|-----------|---------------|---------|
| `production_deploy` | `orchestrator_approver` | Production deployments |
| `infrastructure_destroy` | `platform_owner` | Destroying infrastructure |
| `secrets_rotation` | `platform_owner` | Rotating secrets |
| `database_migration` | `orchestrator_approver` | Database schema changes |
| `pr_merge` | `orchestrator_approver` | Merging pull requests |
| `workflow_resume` | `operator` | Resuming paused workflows |
