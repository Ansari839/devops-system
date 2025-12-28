# Skills & Commands: Agentic DevOps System

**Branch**: `001-multi-agent-devops` | **Date**: 2025-12-25

## Overview

This document defines the skills (slash commands) available in the Agentic DevOps System. Skills are divided into two categories:

1. **SDD Flow Skills** - For spec-driven development workflow
2. **DevOps Operations Skills** - For runtime workflow management

---

## SDD Flow Skills

These skills support the Spec-Driven Development methodology: specify → clarify → plan → tasks → implement → validate.

### /devops.specify

**Purpose**: Create or update a DevOps workflow specification

```yaml
name: devops.specify
description: Create a new DevOps workflow specification from natural language
location: .specify/commands/devops.specify.md
triggers:
  - "Create a new deployment workflow"
  - "Specify a build pipeline"
  - "Define infrastructure provisioning"
```

**Usage**:
```
/devops.specify Deploy Node.js app to Kubernetes with blue-green strategy
```

**Output**: `specs/<feature>/workflow-spec.md` with:
- Workflow name and description
- Required agents
- Task sequence
- Approval gates
- Success criteria

---

### /devops.plan

**Purpose**: Generate implementation plan for a DevOps workflow

```yaml
name: devops.plan
description: Create implementation plan from workflow specification
location: .specify/commands/devops.plan.md
prerequisites:
  - workflow-spec.md exists
```

**Usage**:
```
/devops.plan
```

**Output**: Updates `specs/<feature>/plan.md` with:
- Technical decisions for workflow
- Agent configuration requirements
- Infrastructure dependencies
- Risk assessment

---

### /devops.tasks

**Purpose**: Generate actionable tasks from plan

```yaml
name: devops.tasks
description: Generate implementation tasks for workflow
location: .specify/commands/devops.tasks.md
prerequisites:
  - plan.md exists
```

**Usage**:
```
/devops.tasks
```

**Output**: `specs/<feature>/tasks.md` with:
- Ordered task list with dependencies
- Test cases for each task
- Acceptance criteria
- Estimated complexity

---

### /devops.implement

**Purpose**: Execute implementation tasks

```yaml
name: devops.implement
description: Implement tasks from tasks.md
location: .specify/commands/devops.implement.md
prerequisites:
  - tasks.md exists
```

**Usage**:
```
/devops.implement [--task <task-id>] [--all]
```

**Behavior**:
- Reads tasks.md
- Implements code for each task
- Runs tests after each implementation
- Updates task status

---

### /devops.validate

**Purpose**: Validate workflow against spec and constitution

```yaml
name: devops.validate
description: Validate implemented workflow meets requirements
location: .specify/commands/devops.validate.md
```

**Usage**:
```
/devops.validate
```

**Checks**:
- All spec requirements covered
- Constitution compliance verified
- Schema validation passes
- Integration tests pass

---

## DevOps Operations Skills

These skills manage runtime DevOps workflows.

### /workflow.create

**Purpose**: Create a new workflow instance

```yaml
name: workflow.create
description: Create and optionally start a DevOps workflow
location: .specify/commands/workflow.create.md
agents_required:
  - orchestrator
```

**Usage**:
```
/workflow.create --name "Deploy v2.0" --env production --definition deploy-k8s.yaml
```

**Parameters**:
| Parameter | Required | Description |
|-----------|----------|-------------|
| `--name` | Yes | Workflow display name |
| `--env` | Yes | Environment: sandbox, staging, production |
| `--definition` | Yes | Path to workflow definition YAML |
| `--start` | No | Auto-start after creation |
| `--branch` | No | Git branch for tracking |

**Output**:
```json
{
  "workflowId": "wf-123456",
  "status": "pending",
  "tasks": 5,
  "approvalGates": 1
}
```

---

### /workflow.start

**Purpose**: Start a pending workflow

```yaml
name: workflow.start
description: Start execution of a pending workflow
location: .specify/commands/workflow.start.md
```

**Usage**:
```
/workflow.start wf-123456
```

---

### /workflow.status

**Purpose**: Check workflow status

```yaml
name: workflow.status
description: Get current status of a workflow
location: .specify/commands/workflow.status.md
```

**Usage**:
```
/workflow.status wf-123456 [--verbose]
```

**Output**:
```
Workflow: wf-123456 (Deploy v2.0)
Status: running
Progress: 3/5 tasks complete
Current: kubectl_apply (deployer)
Time elapsed: 4m 32s
```

---

### /workflow.pause

**Purpose**: Pause a running workflow

```yaml
name: workflow.pause
description: Pause workflow execution
location: .specify/commands/workflow.pause.md
```

**Usage**:
```
/workflow.pause wf-123456 --reason "Investigating staging issues"
```

---

### /workflow.resume

**Purpose**: Resume a paused workflow

```yaml
name: workflow.resume
description: Resume paused workflow after approval
location: .specify/commands/workflow.resume.md
requires_approval: true
```

**Usage**:
```
/workflow.resume wf-123456 --approval apr-789
```

---

### /workflow.abort

**Purpose**: Abort a workflow

```yaml
name: workflow.abort
description: Abort workflow and optionally rollback
location: .specify/commands/workflow.abort.md
```

**Usage**:
```
/workflow.abort wf-123456 --reason "Production incident" [--rollback]
```

---

### /approval.list

**Purpose**: List pending approvals

```yaml
name: approval.list
description: Show pending approval requests
location: .specify/commands/approval.list.md
```

**Usage**:
```
/approval.list [--my] [--role orchestrator_approver]
```

**Output**:
```
Pending Approvals (2):

1. apr-001 | production_deploy | Deploy v2.0 to prod
   Workflow: wf-123456
   Requested: 5 minutes ago
   Required: orchestrator_approver

2. apr-002 | workflow_resume | Resume after build fix
   Workflow: wf-789012
   Requested: 2 hours ago
   Required: operator
```

---

### /approval.approve

**Purpose**: Approve a pending request

```yaml
name: approval.approve
description: Approve a pending approval request
location: .specify/commands/approval.approve.md
```

**Usage**:
```
/approval.approve apr-001 --comment "Reviewed deployment plan"
```

---

### /approval.reject

**Purpose**: Reject a pending request

```yaml
name: approval.reject
description: Reject a pending approval request
location: .specify/commands/approval.reject.md
```

**Usage**:
```
/approval.reject apr-001 --reason "Missing rollback plan"
```

---

### /agent.status

**Purpose**: Check agent health

```yaml
name: agent.status
description: Show status of all agents
location: .specify/commands/agent.status.md
```

**Usage**:
```
/agent.status [--type builder]
```

**Output**:
```
Agents (7):

orchestrator  | idle    | v1.0.0 | Last heartbeat: 2s ago
builder-1     | busy    | v1.0.0 | Task: build_image (wf-123)
deployer-1    | idle    | v1.0.0 | Last heartbeat: 5s ago
validator     | idle    | v1.0.0 | Last heartbeat: 3s ago
monitor       | idle    | v1.0.0 | Last heartbeat: 8s ago
auditor       | idle    | v1.0.0 | Last heartbeat: 4s ago
notifier      | idle    | v1.0.0 | Last heartbeat: 6s ago
```

---

### /audit.trace

**Purpose**: Trace workflow execution

```yaml
name: audit.trace
description: Show complete audit trail for a workflow
location: .specify/commands/audit.trace.md
```

**Usage**:
```
/audit.trace wf-123456
```

**Output**:
```
Workflow Trace: wf-123456 (Deploy v2.0)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

10:00:00 | workflow.created  | operator@example.com
10:00:01 | workflow.started  | operator@example.com
10:00:02 | task.started      | build_image (builder-1)
10:02:15 | task.completed    | build_image ✓
10:02:16 | task.started      | push_image (builder-1)
10:03:45 | task.completed    | push_image ✓
10:03:46 | approval.required | production_deploy
10:15:22 | approval.granted  | approver@example.com
10:15:23 | task.started      | kubectl_apply (deployer-1)
10:18:00 | task.completed    | kubectl_apply ✓
10:18:01 | workflow.completed| Duration: 18m 1s
```

---

### /audit.report

**Purpose**: Generate compliance report

```yaml
name: audit.report
description: Generate compliance report for time period
location: .specify/commands/audit.report.md
```

**Usage**:
```
/audit.report --start 2025-12-01 --end 2025-12-25 [--format json|md]
```

---

## Build & Deploy Skills

### /build.image

**Purpose**: Build Docker image

```yaml
name: build.image
description: Build Docker image from Dockerfile
location: .specify/commands/build.image.md
agent: builder
```

**Usage**:
```
/build.image --context . --tag myapp:v1.0 [--no-cache]
```

---

### /deploy.k8s

**Purpose**: Deploy to Kubernetes

```yaml
name: deploy.k8s
description: Deploy application to Kubernetes
location: .specify/commands/deploy.k8s.md
agent: deployer
approval_required_for:
  - production
```

**Usage**:
```
/deploy.k8s --manifest deploy.yaml --namespace prod --env production
```

---

### /deploy.terraform

**Purpose**: Apply Terraform changes

```yaml
name: deploy.terraform
description: Plan and apply Terraform infrastructure
location: .specify/commands/deploy.terraform.md
agent: deployer
approval_required_for:
  - apply (production)
  - destroy (all)
```

**Usage**:
```
/deploy.terraform --dir ./infra --action plan|apply|destroy
```

---

### /deploy.rollback

**Purpose**: Rollback deployment

```yaml
name: deploy.rollback
description: Rollback to previous deployment
location: .specify/commands/deploy.rollback.md
agent: deployer
```

**Usage**:
```
/deploy.rollback --workflow wf-123456 [--to-revision 2]
```

---

## Monitoring Skills

### /monitor.health

**Purpose**: Check application health

```yaml
name: monitor.health
description: Check health of deployed application
location: .specify/commands/monitor.health.md
agent: monitor
```

**Usage**:
```
/monitor.health --endpoints https://api.example.com/health
```

---

### /monitor.metrics

**Purpose**: Collect current metrics

```yaml
name: monitor.metrics
description: Collect metrics snapshot
location: .specify/commands/monitor.metrics.md
agent: monitor
```

**Usage**:
```
/monitor.metrics --target myapp --period 5m
```

---

## Skill Command File Template

Skills are defined in `.specify/commands/` as markdown files:

```markdown
# Command: /workflow.create

## Description
Create a new DevOps workflow instance.

## Parameters
| Name | Type | Required | Default | Description |
|------|------|----------|---------|-------------|
| name | string | Yes | - | Workflow display name |
| env | enum | Yes | - | sandbox, staging, production |
| definition | path | Yes | - | Workflow definition file |
| start | bool | No | false | Auto-start after creation |

## Prerequisites
- Orchestrator agent running
- Valid workflow definition file
- User has operator or higher role

## Execution Steps
1. Validate workflow definition against schema
2. Check environment permissions
3. Create workflow in state.json
4. Optionally start if --start flag
5. Return workflow ID and status

## Example
\`\`\`bash
/workflow.create --name "Deploy v2.0" --env production --definition workflows/deploy-k8s.yaml
\`\`\`

## Output
\`\`\`json
{
  "workflowId": "wf-abc123",
  "status": "pending",
  "environment": "production",
  "tasks": 5,
  "approvalGates": 1
}
\`\`\`
```

---

## Skill Registration

Skills are registered in `.specify/skills.yaml`:

```yaml
version: "1.0"
skills:
  # SDD Flow
  - name: devops.specify
    file: .specify/commands/devops.specify.md
    category: sdd

  - name: devops.plan
    file: .specify/commands/devops.plan.md
    category: sdd

  - name: devops.tasks
    file: .specify/commands/devops.tasks.md
    category: sdd

  # Workflow Management
  - name: workflow.create
    file: .specify/commands/workflow.create.md
    category: workflow

  - name: workflow.status
    file: .specify/commands/workflow.status.md
    category: workflow

  # Build & Deploy
  - name: build.image
    file: .specify/commands/build.image.md
    category: build
    agent: builder

  - name: deploy.k8s
    file: .specify/commands/deploy.k8s.md
    category: deploy
    agent: deployer
```

---

## Integration with Claude Code

Skills integrate with the existing SpecKit Plus framework:

```typescript
// packages/core/src/skills/registry.ts
import { Skill, SkillRegistry } from '@specify/core';

const devopsSkills: Skill[] = [
  {
    name: 'workflow.create',
    description: 'Create a new DevOps workflow',
    handler: async (args, context) => {
      const orchestrator = context.getAgent('orchestrator');
      return orchestrator.createWorkflow(args);
    }
  },
  // ... more skills
];

export function registerDevOpsSkills(registry: SkillRegistry): void {
  devopsSkills.forEach(skill => registry.register(skill));
}
```
