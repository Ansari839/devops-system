# Implementation Plan: Agentic DevOps System

**Branch**: `001-multi-agent-devops` | **Date**: 2025-12-25 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `/specs/001-multi-agent-devops/spec.md`

**Note**: This template is filled in by the `/sp.plan` command. See `.specify/templates/commands/plan.md` for the execution workflow.

## Summary

Multi-Agent DevOps Orchestration platform enabling safe, auditable, and reproducible DevOps workflows through coordinated agent execution. The system implements an Orchestrator-centric architecture where specialized agents (Builder, Deployer, Validator, Monitor, Auditor, Notifier) execute tasks within sandboxed environments, with mandatory human approval gates for production operations. State is persisted in `.devops/state.json` with JSON schema validation for all reports.

## Technical Context

**Language/Version**: Node.js 22 LTS (v22.x)
**Primary Dependencies**:
- Dockerode (v4.x) - Docker container management
- Next.js 15+ (App Router) - Dashboard/UI with WebSocket support
- Ajv - JSON Schema validation
- Winston/Pino - Structured logging
- node-vault - HashiCorp Vault integration

**Storage**:
- Primary: `.devops/state.json` (file-based, atomic writes)
- Logs: ELK Stack (Elasticsearch, Logstash, Kibana)
- Optional scaling: MongoDB/SQLite for state persistence

**Testing**:
- Vitest - Unit and integration tests
- Playwright - E2E testing for dashboard
- Contract tests - JSON Schema validation

**Target Platform**: Linux server (Docker/Kubernetes environments)

**Project Type**: Web application (backend agents + frontend dashboard)

**Performance Goals**:
- State updates persisted within 1 second (SC-014)
- Approval notifications within 30 seconds (SC-015)
- Support 10+ concurrent workflows (SC-016)

**Constraints**:
- No direct production access without approval
- Sandboxed/VM execution only
- All reports must validate against JSON schemas
- Secrets from Vault/Secrets Manager only (never hardcoded)

**Scale/Scope**:
- 7 agent types (Orchestrator, Builder, Deployer, Validator, Monitor, Auditor, Notifier)
- Single-tenant v1
- 90-day hot storage, 1-year cold archive

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

### Principle Compliance

| Principle | Status | Verification |
|-----------|--------|--------------|
| **I. Safety First** | ✅ PASS | All agents execute in sandbox/VM; production requires Orchestrator Approver approval; no direct production modifications |
| **II. Human-in-the-Loop** | ✅ PASS | Approval gates defined for production deployments, infrastructure destruction, secrets rotation, DB migrations, PR merges |
| **III. Reproducibility** | ✅ PASS | State persisted in `.devops/state.json`; deterministic workflows; versioned environments; scope limited to sandbox |
| **IV. Modularity** | ✅ PASS | Each agent has single responsibility; standardized interfaces (report.schema.json); independently deployable |
| **V. Auditability** | ✅ PASS | ELK Stack logging; immutable audit trails; compliance report generation; 90-day hot + 1-year cold retention |

### Constraint Compliance

| Constraint | Status | Implementation |
|------------|--------|----------------|
| No Direct Production Access | ✅ PASS | Sandbox/VM execution mandatory; approval gates block unapproved production changes |
| Sandboxed Execution | ✅ PASS | Agents run in Docker containers; production systems not directly accessible |
| Secure Secrets | ✅ PASS | Vault/AWS SM/GCP SM integration; no hardcoded secrets; secrets scanning |
| Explicit Approval | ✅ PASS | Workflow pauses on errors; resume requires explicit human authorization |
| Schema Compliance | ✅ PASS | Validator agent validates all reports against `report.schema.json`; state validated against `state.schema.json` |

### Tool Compliance

| Category | Approved | Used | Status |
|----------|----------|------|--------|
| Containerization | Docker | Docker (Dockerode) | ✅ |
| Infrastructure | Terraform, Kubernetes | Terraform CLI, kubectl | ✅ |
| Version Control | GitHub, GitLab | GitHub/GitLab | ✅ |
| Monitoring | Prometheus, Grafana | Prometheus, Grafana | ✅ |
| Logging | ELK Stack | ELK Stack | ✅ |
| Secrets | Vault, AWS SM, GCP SM | node-vault, AWS SDK | ✅ |

### Gate Result: ✅ PASS - No violations. Proceed to Phase 0.

## Project Structure

### Documentation (this feature)

```text
specs/001-multi-agent-devops/
├── plan.md              # This file (/sp.plan command output)
├── research.md          # Phase 0 output - technology decisions
├── data-model.md        # Phase 1 output - entity definitions
├── agents.md            # Subagent specifications and interfaces
├── skills.md            # SDD flow and DevOps operation skills
├── quickstart.md        # Developer setup guide
├── contracts/           # API and event contracts
│   ├── openapi.yaml     # REST API contract for dashboard/agent communication
│   └── events.schema.json # Event schema for agent-orchestrator messaging
└── tasks.md             # Phase 2 output (/sp.tasks command - NOT created by /sp.plan)
```

### Source Code (repository root)

```text
# Multi-agent DevOps system with backend agents + frontend dashboard

packages/
├── core/                     # Shared core library
│   ├── src/
│   │   ├── types/           # TypeScript interfaces (Workflow, Task, Agent, Report)
│   │   ├── schemas/         # JSON Schema definitions
│   │   ├── state/           # State management utilities
│   │   └── validation/      # Schema validation (Ajv)
│   └── tests/
│
├── agents/                   # Agent implementations
│   ├── orchestrator/        # Workflow coordination, approval routing
│   ├── builder/             # Docker image builds
│   ├── deployer/            # Kubernetes/Terraform deployments
│   ├── validator/           # Report/state schema validation
│   ├── monitor/             # Prometheus metrics collection
│   ├── auditor/             # Audit trail aggregation
│   └── notifier/            # Approval requests, alerts
│
└── dashboard/               # Next.js 15 App Router
    ├── src/
    │   ├── app/             # App Router pages
    │   │   ├── api/         # Route handlers
    │   │   ├── workflows/   # Workflow management UI
    │   │   ├── approvals/   # Approval queue UI
    │   │   └── audit/       # Audit log viewer
    │   ├── components/      # React components
    │   └── lib/             # Client utilities
    └── tests/

.devops/
├── state.json               # Workflow state (primary storage)
├── schemas/
│   ├── state.schema.json    # State validation schema
│   └── report.schema.json   # Agent report validation schema
├── roles.json               # Human role assignments
└── examples/                # Reference workflow definitions

tests/
├── contract/                # Schema validation tests
├── integration/             # Agent workflow tests
└── e2e/                     # Playwright dashboard tests
```

**Structure Decision**: Web application with monorepo (packages/) structure. Selected for:
1. Separation of concerns: agents are independent packages with shared core
2. Dashboard as standalone Next.js app with API routes
3. Centralized `.devops/` for runtime state and configuration
4. Clear test hierarchy: unit (per package), integration (agents), e2e (dashboard)

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

*No violations - Constitution Check passed. Table not required.*

## Subagents

The system implements 7 specialized subagents. See [agents.md](./agents.md) for full specifications.

| Agent | Type | Responsibility | Key Capabilities |
|-------|------|----------------|------------------|
| **Orchestrator** | Core | Central coordination | Workflow management, approval gates, message routing |
| **Builder** | Optional | Container builds | `build_image`, `push_image`, `tag_image` |
| **Deployer** | Optional | Infrastructure | `terraform_plan/apply`, `kubectl_apply`, `rollback` |
| **Validator** | Core | Schema validation | `validate_report`, `validate_state`, `validate_contract` |
| **Monitor** | Optional | Metrics/health | `check_health`, `collect_metrics`, `check_alerts` |
| **Auditor** | Core | Audit trails | `aggregate_logs`, `generate_report`, `trace_workflow` |
| **Notifier** | Optional | Notifications | `send_approval_request`, `send_alert`, `send_completion` |

### Agent Communication

- **Pattern**: Hub-and-spoke via Orchestrator (ADR-0001)
- **Core agents**: Always included (Orchestrator, Validator, Auditor)
- **Optional agents**: Per workflow definition

## Skills (Slash Commands)

The system provides skills for SDD workflow and DevOps operations. See [skills.md](./skills.md) for full documentation.

### SDD Flow Skills

| Skill | Purpose |
|-------|---------|
| `/devops.specify` | Create workflow specification from requirements |
| `/devops.plan` | Generate implementation plan |
| `/devops.tasks` | Generate actionable tasks |
| `/devops.implement` | Execute implementation tasks |
| `/devops.validate` | Validate against spec and constitution |

### DevOps Operations Skills

| Skill | Purpose |
|-------|---------|
| `/workflow.create` | Create new workflow instance |
| `/workflow.start` | Start pending workflow |
| `/workflow.status` | Check workflow status |
| `/workflow.pause` | Pause running workflow |
| `/workflow.resume` | Resume paused workflow |
| `/workflow.abort` | Abort workflow |
| `/approval.list` | List pending approvals |
| `/approval.approve` | Approve request |
| `/approval.reject` | Reject request |
| `/agent.status` | Check agent health |
| `/audit.trace` | Trace workflow execution |
| `/audit.report` | Generate compliance report |

### Build & Deploy Skills

| Skill | Purpose |
|-------|---------|
| `/build.image` | Build Docker image |
| `/deploy.k8s` | Deploy to Kubernetes |
| `/deploy.terraform` | Apply Terraform changes |
| `/deploy.rollback` | Rollback deployment |
| `/monitor.health` | Check application health |
| `/monitor.metrics` | Collect metrics snapshot |
