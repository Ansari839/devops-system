<!--
  SYNC IMPACT REPORT
  ==================
  Version change: 1.0.0 → 1.1.0 (Minor - expanded guidance)

  Modified principles:
  - III. Reproducibility - Clarified scope to sandboxed environments only

  Added sections:
  - Human Roles (new)
  - Reporting Schema (expanded with JSON definitions)
  - Edge Cases & Recovery (new)
  - State Schema Reference (new)
  - PR Template Reference (new)
  - Success Criteria Validation Mapping (expanded)
  - ADR Process Details (expanded with roles, timelines, conflict resolution)

  Templates requiring updates:
  - ✅ plan-template.md - No updates required
  - ✅ spec-template.md - No updates required
  - ✅ tasks-template.md - No updates required

  Follow-up TODOs:
  - Create .devops/schemas/state.schema.json
  - Create .devops/schemas/report.schema.json
  - Create .github/PULL_REQUEST_TEMPLATE.md
-->

# Agentic DevOps System Constitution

Multi-Agent DevOps Orchestration Platform

## Human Roles

The following human roles are recognized in the system:

| Role | Responsibilities | Approval Authority |
|------|------------------|-------------------|
| **Platform Owner** | Constitution amendments, tool additions, role assignments | Constitution changes, ADR approval |
| **Orchestrator Approver** | Production deployments, PR merges, workflow gate approvals | Production gates, merge approval |
| **Operator** | Workflow initiation, error resolution, routine approvals | Non-production gates, retry authorization |
| **Observer** | Audit review, compliance verification, read-only access | None (read-only) |

**Role Assignment**: Roles MUST be explicitly assigned in `.devops/roles.json`. Unassigned users default to Observer role.

## Core Principles

### I. Safety First

Production environments MUST be protected from direct agent modifications. No agent can make direct production changes without explicit human approval. All potentially destructive operations MUST be gated behind approval workflows. This principle is NON-NEGOTIABLE and supersedes all other operational considerations.

**Rationale**: In multi-agent systems, autonomous actions can cascade unpredictably. Protecting production ensures that errors in agent logic, misconfigured workflows, or unexpected edge cases cannot cause irreversible damage to live systems.

**Precedence**: When Safety First conflicts with other principles (e.g., Reproducibility), Safety First always wins. Example: A reproducible workflow that could accidentally modify production MUST be blocked.

### II. Human-in-the-Loop Oversight

Critical workflow steps MUST require explicit human approval before execution. Approval checkpoints MUST be clearly defined in workflow configurations. The system MUST pause and wait for human decision at designated gates. Approval records MUST be timestamped and attributed to specific users.

**Approval Gates** (require Orchestrator Approver or higher):
- Production deployments
- Infrastructure destruction (Terraform destroy)
- Secrets rotation affecting production
- Database migrations
- PR merges to main/master

**Routine Gates** (Operator or higher):
- Sandbox/staging deployments
- Branch creation
- Non-production workflow resumption

**Rationale**: While automation increases efficiency, human judgment remains essential for high-stakes decisions. This principle ensures that agents augment rather than replace human decision-making at critical junctures.

### III. Reproducibility

All task executions and outputs MUST be logged and traceable. Given identical inputs and state, workflows MUST produce identical outputs. Execution environments MUST be versioned and documented. State transitions MUST be deterministic and replayable.

**Scope Limitation**: Reproducibility guarantees apply ONLY to sandboxed execution environments. Production systems are explicitly excluded to prevent accidental modifications during replay or debugging. Any attempt to replay workflows against production MUST be blocked by Safety First controls.

**Rationale**: Reproducibility enables debugging, auditing, and continuous improvement. When issues arise, teams must be able to recreate the exact conditions that led to a problem—safely, in isolation.

### IV. Modularity & Reusability

Agents MUST be designed as self-contained, reusable components. Each agent MUST have a single, well-defined responsibility. Agent interfaces MUST be standardized for interoperability. Agents MUST be independently testable and deployable.

**Rationale**: Modular design reduces complexity, enables parallel development, and allows agents to be reused across different projects and workflows without modification.

### V. Auditability

All tasks, errors, approvals, and state changes MUST be logged for review. Logs MUST include sufficient context to reconstruct the decision chain. Audit trails MUST be immutable once written. The system MUST support compliance reporting and forensic analysis.

**Rationale**: Auditability is essential for security, compliance, and continuous improvement. Complete audit trails enable post-incident analysis and demonstrate regulatory compliance.

## Key Standards

### Execution Environment

- All tasks MUST execute in isolated sandbox, VM, or approved local environments
- Production systems MUST NOT be directly accessible from agent execution contexts
- Environment configurations MUST be version-controlled and reproducible
- Environment isolation MUST be verified before workflow execution begins

### Branch Discipline

- Task-specific branches MUST follow the pattern: `devops/<agent>/<task>`
- Direct commits to main/master branches are PROHIBITED
- Branch naming MUST clearly identify the responsible agent and task
- Stale branches (>30 days inactive) SHOULD be flagged for cleanup

### PR Workflow

All merges MUST require human approval OR orchestrator agent approval. PR descriptions MUST follow the standard template.

**PR Template Reference**: `.github/PULL_REQUEST_TEMPLATE.md`

```markdown
## Summary
[Brief description of changes]

## Changes
- [ ] Change 1
- [ ] Change 2

## Test Results
- [ ] Unit tests passed
- [ ] Integration tests passed
- [ ] Contract tests passed

## Rollback Procedure
1. [Step 1]
2. [Step 2]

## Checklist
- [ ] Constitution compliance verified
- [ ] No secrets in code
- [ ] State schema compatible
```

### State Management

All task states MUST be persisted in `.devops/state.json`. State files MUST be atomic and consistent. State MUST be recoverable after system restart or failure.

**State Schema Reference**: `.devops/schemas/state.schema.json`

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["version", "workflows"],
  "properties": {
    "version": { "type": "string", "pattern": "^\\d+\\.\\d+\\.\\d+$" },
    "last_updated": { "type": "string", "format": "date-time" },
    "workflows": {
      "type": "object",
      "additionalProperties": {
        "type": "object",
        "required": ["id", "status", "started_at"],
        "properties": {
          "id": { "type": "string" },
          "status": { "enum": ["pending", "running", "paused", "completed", "failed", "approved", "rejected"] },
          "started_at": { "type": "string", "format": "date-time" },
          "completed_at": { "type": "string", "format": "date-time" },
          "current_task": { "type": "string" },
          "error": { "type": "object" },
          "approvals": { "type": "array" },
          "agent": { "type": "string" },
          "branch": { "type": "string" }
        }
      }
    }
  }
}
```

### Error Handling

- Workflow MUST pause on errors; automatic retry is PROHIBITED without explicit configuration
- User resolution MUST be required before workflow resume
- Error context MUST be preserved for debugging

### Reporting

Each agent MUST generate structured logs and reports conforming to the standard schema.

**Report Schema Reference**: `.devops/schemas/report.schema.json`

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "required": ["task_id", "agent", "status", "started_at", "completed_at"],
  "properties": {
    "task_id": { "type": "string", "description": "Unique task identifier" },
    "agent": { "type": "string", "description": "Agent name that executed the task" },
    "status": { "enum": ["success", "failure", "partial", "skipped"] },
    "started_at": { "type": "string", "format": "date-time" },
    "completed_at": { "type": "string", "format": "date-time" },
    "duration_ms": { "type": "integer", "minimum": 0 },
    "inputs": { "type": "object", "description": "Task input parameters" },
    "outputs": { "type": "object", "description": "Task output data" },
    "errors": {
      "type": "array",
      "items": {
        "type": "object",
        "required": ["code", "message"],
        "properties": {
          "code": { "type": "string" },
          "message": { "type": "string" },
          "stack": { "type": "string" },
          "recoverable": { "type": "boolean" }
        }
      }
    },
    "metrics": {
      "type": "object",
      "properties": {
        "cpu_percent": { "type": "number" },
        "memory_mb": { "type": "number" },
        "network_bytes": { "type": "integer" }
      }
    }
  }
}
```

**Validation**: Reports MUST be validated against this schema by the Validator agent before workflow proceeds.

## Edge Cases & Recovery

### CI/CD Pipeline Failures

| Failure Type | Detection | Recovery Action | Approval Required |
|--------------|-----------|-----------------|-------------------|
| Build failure | Non-zero exit code | Pause workflow, notify Operator | Operator to resume/abort |
| Test failure | Test runner report | Pause workflow, preserve logs | Operator to resume/abort |
| Deployment timeout | No response within configured timeout | Rollback initiated, pause for review | Orchestrator Approver |
| Registry unavailable | Connection error | Retry 3x with exponential backoff, then pause | Operator to resume |

### Terraform Failures

| Failure Type | Detection | Recovery Action | Approval Required |
|--------------|-----------|-----------------|-------------------|
| Plan error | Terraform exit code 1 | Pause, preserve plan output | Operator to fix and retry |
| Apply error | Terraform exit code 1 | Pause, DO NOT auto-rollback | Orchestrator Approver |
| State lock conflict | Lock acquisition failure | Retry 3x (30s interval), then pause | Operator |
| Provider auth failure | 401/403 response | Pause, flag for secrets review | Orchestrator Approver |

### Secrets Management

| Failure Type | Detection | Recovery Action | Approval Required |
|--------------|-----------|-----------------|-------------------|
| Secret not found | 404 from Vault/SM | Pause workflow immediately | Orchestrator Approver |
| Secret expired | Expiration metadata | Trigger rotation workflow, pause dependent tasks | Orchestrator Approver |
| Rotation failure | Rotation API error | Pause, preserve old secret until resolved | Platform Owner |
| Access denied | 403 from Vault/SM | Pause, audit access policies | Platform Owner |

### Retry Policy

Automatic retries are ONLY permitted for the following transient errors:

| Error Category | Max Retries | Backoff Strategy | Escalation |
|----------------|-------------|------------------|------------|
| Network timeout | 3 | Exponential (1s, 2s, 4s) | Pause after max retries |
| Rate limiting (429) | 5 | Respect Retry-After header | Pause after max retries |
| Service unavailable (503) | 3 | Exponential (5s, 10s, 20s) | Pause after max retries |

All other errors MUST pause immediately without retry.

## Constraints

### Hard Constraints (NON-NEGOTIABLE)

- **No Direct Production Access**: Agents MUST NOT push directly to production environments
- **Sandboxed Execution**: Execution environment MUST be sandboxed or an approved VM
- **Secure Secrets**: Secrets and sensitive data MUST be stored in Vault or Secrets Manager
- **Explicit Approval**: Workflow resume after errors MUST require explicit human approval
- **Schema Compliance**: All reports and state files MUST validate against defined schemas

### Tool Constraints

The system MUST use only the following approved tools:

| Category | Approved Tools |
|----------|----------------|
| Containerization | Docker |
| Infrastructure | Terraform, Kubernetes |
| Version Control | GitHub, GitLab |
| Monitoring | Prometheus, Grafana |
| Logging | ELK Stack (Elasticsearch, Logstash, Kibana) |
| Secrets | HashiCorp Vault, AWS Secrets Manager, GCP Secret Manager |

Any tool additions MUST be documented via ADR and approved before use.

## Success Criteria

### Operational Success

| Criterion | Validation Agent | Check Method |
|-----------|------------------|--------------|
| All DevOps tasks execute safely | SafetyValidator | Verify no production writes without approval |
| All tasks execute reproducibly | ReproducibilityValidator | Replay in sandbox, compare outputs |
| State reflects task completion | StateValidator | Query `.devops/state.json`, verify status |
| State reflects error conditions | StateValidator | Verify error object populated on failure |
| State reflects approval status | StateValidator | Verify approvals array on gated tasks |

### Validation Success

| Criterion | Validation Agent | Check Method |
|-----------|------------------|--------------|
| Agents produce valid reports | SchemaValidator | Validate against `report.schema.json` |
| Reports verified by Validator | OrchestratorAgent | Check validation timestamp in report |
| Invalid reports trigger pause | WorkflowEngine | Verify workflow status = paused on schema error |

### Security Success

| Criterion | Validation Agent | Check Method |
|-----------|------------------|--------------|
| No unapproved production changes | AuditAgent | Scan production logs for unattributed changes |
| Secrets in approved storage | SecretsValidator | Scan codebase for hardcoded secrets |
| Agent communications authenticated | NetworkValidator | Verify mTLS/API key on all agent calls |

### Audit Success

| Criterion | Validation Agent | Check Method |
|-----------|------------------|--------------|
| Workflow audit-ready | AuditAgent | Generate compliance report, verify completeness |
| Logs reconstruct decision chain | AuditAgent | Trace any task back to initiating approval |
| PRs document changes | PRValidator | Verify PR template fields populated |
| State tracking visible | DashboardAgent | Verify real-time state rendering |

## Governance

### Amendment Process

1. **Proposal**: Proposed amendments MUST be documented in an ADR using `/sp.adr`
2. **Review Period**: Minimum 48-hour review period for MINOR changes, 1-week for MAJOR
3. **Approval**: Platform Owner approval required; quorum of 2 Orchestrator Approvers for MAJOR
4. **Implementation**: Amendments MUST include migration plan for existing workflows
5. **Communication**: All stakeholders notified via designated channel within 24 hours

### Conflict Resolution

When stakeholders disagree on amendments:

1. **Discussion**: 72-hour discussion period in designated channel
2. **Escalation**: If unresolved, Platform Owner makes final decision
3. **Documentation**: Dissenting opinions recorded in ADR for future reference
4. **Appeal**: MAJOR decisions may be revisited after 90 days with new evidence

### ADR Requirements

Each ADR MUST include:

- **Title**: Clear, descriptive title
- **Status**: Proposed → Accepted/Rejected → Superseded
- **Context**: Problem statement and constraints
- **Decision**: Chosen approach with rationale
- **Alternatives**: Other options considered with trade-offs
- **Consequences**: Expected positive and negative outcomes
- **Stakeholders**: Who was consulted, who approved
- **Timeline**: Decision date, implementation deadline

### Compliance

- All PRs and reviews MUST verify constitution compliance
- Automated checks SHOULD enforce measurable constraints
- Manual review MUST catch principle violations
- Compliance violations MUST be logged and reported to Platform Owner

### Version Policy

- **MAJOR**: Backward-incompatible changes to principles or constraints
- **MINOR**: New principles, sections, or materially expanded guidance
- **PATCH**: Clarifications, wording improvements, non-semantic changes

### Hierarchy

This constitution supersedes all other practices and guidelines. In case of conflict, constitution principles take precedence. Runtime guidance documents MUST align with this constitution.

## Reference Documents

| Document | Location | Purpose |
|----------|----------|---------|
| State Schema | `.devops/schemas/state.schema.json` | Workflow state validation |
| Report Schema | `.devops/schemas/report.schema.json` | Agent report validation |
| PR Template | `.github/PULL_REQUEST_TEMPLATE.md` | Standardized PR format |
| Roles Config | `.devops/roles.json` | Human role assignments |
| Workflow Examples | `.devops/examples/` | Reference workflow definitions |

**Version**: 1.1.0 | **Ratified**: 2025-12-25 | **Last Amended**: 2025-12-25
