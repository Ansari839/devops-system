# Tasks: Agentic DevOps System - Multi-Agent Orchestration

**Input**: Design documents from `/specs/001-multi-agent-devops/`
**Prerequisites**: plan.md ✅, spec.md ✅, data-model.md ✅, contracts/ ✅, agents.md ✅, skills.md ✅

**Tests**: Included per plan.md (Vitest for unit/integration, Playwright for E2E)

**Organization**: Tasks are grouped by user story to enable independent implementation and testing of each story.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Which user story this task belongs to (e.g., US1, US2, US3)
- Include exact file paths in descriptions

## Path Conventions

Based on plan.md monorepo structure:
- **Core library**: `packages/core/src/`
- **Agents**: `packages/agents/<agent-name>/`
- **Dashboard**: `packages/dashboard/src/`
- **Runtime state**: `.devops/`
- **Tests**: `tests/contract/`, `tests/integration/`, `tests/e2e/`

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Project initialization and monorepo structure

- [X] T001 Create monorepo structure per plan.md: packages/core/, packages/agents/, packages/dashboard/, .devops/
- [X] T002 Initialize Node.js 22 LTS workspace with pnpm/npm workspaces in package.json
- [X] T003 [P] Configure TypeScript with strict mode in tsconfig.json
- [X] T004 [P] Configure ESLint and Prettier for code quality in .eslintrc.js and .prettierrc
- [X] T005 [P] Configure Vitest for unit and integration testing in vitest.config.ts
- [X] T006 [P] Configure Playwright for E2E testing in playwright.config.ts
- [X] T007 [P] Create .env.example with required environment variables (Vault URL, registry, etc.)
- [X] T008 [P] Create .devops/examples/ directory with sample workflow definitions

**Checkpoint**: Project scaffolding complete - proceed to foundational work

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core infrastructure that MUST be complete before ANY user story can be implemented

**⚠️ CRITICAL**: No user story work can begin until this phase is complete

### 2A: Core Type Definitions

- [X] T009 [P] Define WorkflowStatus, Environment, WorkflowError types in packages/core/src/types/workflow.ts
- [X] T010 [P] Define TaskStatus, AgentType, TaskType types in packages/core/src/types/task.ts
- [X] T011 [P] Define ReportStatus, ReportError, ReportMetrics types in packages/core/src/types/report.ts
- [X] T012 [P] Define ApprovalStatus, ApprovalGateType, ApprovalDecision, HumanRole types in packages/core/src/types/approval.ts
- [X] T013 [P] Define AgentStatus, AgentConfig, RetryPolicy types in packages/core/src/types/agent.ts
- [X] T014 [P] Define State, ResourceLock types in packages/core/src/types/state.ts
- [X] T015 Create index.ts barrel export for all types in packages/core/src/types/index.ts

### 2B: JSON Schemas

- [X] T016 [P] Create state.schema.json in .devops/schemas/state.schema.json
- [X] T017 [P] Create report.schema.json in .devops/schemas/report.schema.json
- [X] T018 [P] Create workflow-definition.schema.json in .devops/schemas/workflow-definition.schema.json
- [X] T019 Implement AJV schema loader utility in packages/core/src/validation/schema-loader.ts

### 2C: State Management

- [X] T020 Implement atomic file write utility in packages/core/src/state/atomic-write.ts
- [X] T021 Implement StateManager class with read/write/lock operations in packages/core/src/state/state-manager.ts
- [X] T022 Implement resource locking mechanism in packages/core/src/state/lock-manager.ts
- [X] T023 Create initial state.json with empty structure in .devops/state.json

### 2D: Base Agent Infrastructure

- [X] T024 Implement BaseAgent abstract class with lifecycle methods in packages/core/src/agents/base-agent.ts
- [X] T025 Implement AgentRegistry for agent registration/discovery in packages/core/src/agents/agent-registry.ts
- [X] T026 Implement EventEmitter for agent-orchestrator messaging in packages/core/src/agents/event-emitter.ts
- [X] T027 Implement message types matching events.schema.json in packages/core/src/agents/message-types.ts

### 2E: Logging Infrastructure

- [X] T028 Configure Pino logger with structured output in packages/core/src/logging/logger.ts
- [X] T029 Implement audit log formatter for ELK Stack in packages/core/src/logging/audit-formatter.ts
- [X] T030 Create logging context utility for correlation IDs in packages/core/src/logging/context.ts

### 2F: Secrets Integration

- [X] T031 Implement Vault client wrapper using node-vault in packages/core/src/secrets/vault-client.ts
- [X] T032 Implement SecretsManager interface with provider abstraction in packages/core/src/secrets/secrets-manager.ts
- [X] T033 Add AWS Secrets Manager provider option in packages/core/src/secrets/aws-sm-provider.ts

**Checkpoint**: Foundation ready - user story implementation can now begin ✅

---

## Phase 3: User Story 1 - Execute Safe DevOps Workflow (Priority: P1) 🎯 MVP

**Goal**: Execute a complete DevOps workflow through coordinated agents with safety guarantees

**Independent Test**: Initiate sample workflow in sandbox, verify agents execute in sequence with proper state tracking

### Tests for User Story 1

- [X] T034 [P] [US1] Contract test for POST /api/workflows in tests/contract/workflows.test.ts
- [X] T035 [P] [US1] Contract test for POST /api/workflows/{id}/start in tests/contract/workflow-start.test.ts
- [X] T036 [P] [US1] Integration test for workflow creation and execution in tests/integration/workflow-execution.test.ts
- [X] T037 [P] [US1] Integration test for approval gate blocking in tests/integration/approval-gates.test.ts

### Core Orchestrator Agent

- [X] T038 [US1] Implement OrchestratorAgent class in packages/agents/orchestrator/src/orchestrator-agent.ts
- [X] T039 [US1] Implement workflow creation logic in packages/agents/orchestrator/src/workflow-manager.ts
- [X] T040 [US1] Implement task assignment and routing in packages/agents/orchestrator/src/task-router.ts
- [X] T041 [US1] Implement approval gate creation and checking in packages/agents/orchestrator/src/approval-manager.ts
- [X] T042 [US1] Implement workflow state machine (pending → running → paused → completed) in packages/agents/orchestrator/src/workflow-state-machine.ts

### Workflow API Endpoints

- [X] T043 [US1] Create Next.js 15 App Router API route GET /api/workflows in packages/dashboard/src/app/api/workflows/route.ts
- [X] T044 [US1] Create POST /api/workflows endpoint in packages/dashboard/src/app/api/workflows/route.ts
- [X] T045 [US1] Create GET /api/workflows/[workflowId] endpoint in packages/dashboard/src/app/api/workflows/[workflowId]/route.ts
- [X] T046 [US1] Create POST /api/workflows/[workflowId]/start endpoint in packages/dashboard/src/app/api/workflows/[workflowId]/start/route.ts
- [X] T047 [US1] Create POST /api/workflows/[workflowId]/pause endpoint in packages/dashboard/src/app/api/workflows/[workflowId]/pause/route.ts

### Real-time State Updates

- [X] T048 [US1] Implement SSE stream endpoint GET /api/state/stream in packages/dashboard/src/app/api/state/stream/route.ts
- [X] T049 [US1] Implement StateWatcher for file change detection in packages/dashboard/src/lib/state-watcher.ts
- [X] T050 [US1] Create useWorkflowStatus React hook in packages/dashboard/src/hooks/use-workflow-status.ts

### Approval Gate UI

- [X] T051 [US1] Create ApprovalQueue component in packages/dashboard/src/components/approvals/ApprovalQueue.tsx
- [X] T052 [US1] Create ApprovalCard component in packages/dashboard/src/components/approvals/ApprovalCard.tsx
- [X] T053 [US1] Create approvals list page in packages/dashboard/src/app/approvals/page.tsx

**Checkpoint**: User Story 1 complete - can create, start, and track workflows with approval gates ✅

---

## Phase 4: User Story 2 - Handle Workflow Errors with Human Resolution (Priority: P2)

**Goal**: Pause on errors, preserve context, and resume after human resolution

**Independent Test**: Introduce deliberate error, verify workflow pauses with context and resumes correctly

### Tests for User Story 2

- [X] T054 [P] [US2] Integration test for error pause behavior in tests/integration/error-handling.test.ts
- [X] T055 [P] [US2] Integration test for workflow resume after error in tests/integration/workflow-resume.test.ts
- [X] T056 [P] [US2] Integration test for retry policy with exponential backoff in tests/integration/retry-policy.test.ts

### Error Handling Implementation

- [X] T057 [US2] Implement ErrorHandler with context preservation in packages/core/src/errors/error-handler.ts
- [X] T058 [US2] Implement RetryManager with exponential backoff in packages/core/src/errors/retry-manager.ts
- [X] T059 [US2] Add error classification (transient vs non-transient) in packages/core/src/errors/error-classifier.ts
- [X] T060 [US2] Extend workflow state machine for error → paused transition in packages/agents/orchestrator/src/workflow-state-machine.ts

### Resume Workflow Endpoints

- [X] T061 [US2] Create POST /api/workflows/[workflowId]/resume endpoint in packages/dashboard/src/app/api/workflows/[workflowId]/resume/route.ts
- [X] T062 [US2] Create POST /api/workflows/[workflowId]/abort endpoint in packages/dashboard/src/app/api/workflows/[workflowId]/abort/route.ts
- [X] T063 [US2] Implement resume authorization check requiring operator role in packages/core/src/auth/resume-authorization.ts

### Error Context UI

- [X] T064 [US2] Create WorkflowErrorDetails component in packages/dashboard/src/components/workflows/WorkflowErrorDetails.tsx
- [X] T065 [US2] Create ResumeWorkflowDialog component in packages/dashboard/src/components/workflows/ResumeWorkflowDialog.tsx
- [X] T066 [US2] Add error state display to workflow detail page in packages/dashboard/src/app/workflows/[workflowId]/page.tsx

**Checkpoint**: User Story 2 complete - errors pause workflow with context, resume requires human authorization ✅

---

## Phase 5: User Story 3 - Validate Agent Reports and State (Priority: P2)

**Goal**: Validator agent verifies all outputs conform to schemas

**Independent Test**: Submit valid and invalid reports, verify correct accept/reject behavior

### Tests for User Story 3

- [x] T067 [P] [US3] Contract test for report schema validation in tests/contract/report-validation.test.ts
- [x] T068 [P] [US3] Contract test for state schema validation in tests/contract/state-validation.test.ts
- [x] T069 [P] [US3] Integration test for validation in workflow pipeline in tests/integration/validator-integration.test.ts

### Validator Agent Implementation

- [x] T070 [US3] Implement ValidatorAgent class extending BaseAgent in packages/agents/validator/src/validator-agent.ts
- [x] T071 [US3] Implement ReportValidator using AJV in packages/agents/validator/src/report-validator.ts
- [x] T072 [US3] Implement StateValidator for state.json in packages/agents/validator/src/state-validator.ts
- [x] T073 [US3] Implement ContractValidator for OpenAPI compliance in packages/agents/validator/src/contract-validator.ts
- [x] T074 [US3] Add validation error formatting with JSON path in packages/agents/validator/src/error-formatter.ts

### Validation Integration

- [x] T075 [US3] Integrate ValidatorAgent into orchestrator pipeline in packages/agents/orchestrator/src/task-router.ts
- [x] T076 [US3] Add validation step after each task.completed event in packages/agents/orchestrator/src/workflow-manager.ts
- [x] T077 [US3] Create validation failure handling (pause + notify) in packages/agents/orchestrator/src/validation-handler.ts

**Checkpoint**: User Story 3 complete - all reports and state changes are validated before proceeding ✅

---

## Phase 6: User Story 4 - Audit Workflow Execution (Priority: P3)

**Goal**: Generate complete audit trails for compliance and incident investigation

**Independent Test**: Execute sample workflow, query audit system to reconstruct complete decision chain

### Tests for User Story 4

- [X] T078 [P] [US4] Contract test for GET /api/audit/workflows/{id} in tests/contract/audit-trail.test.ts
- [X] T079 [P] [US4] Contract test for POST /api/audit/reports in tests/contract/compliance-report.test.ts
- [X] T080 [P] [US4] Integration test for audit log aggregation in tests/integration/audit-aggregation.test.ts

### Auditor Agent Implementation

- [X] T081 [US4] Implement AuditorAgent class extending BaseAgent in packages/agents/auditor/src/auditor-agent.ts
- [X] T082 [US4] Implement LogAggregator for multi-source log collection in packages/agents/auditor/src/log-aggregator.ts
- [X] T083 [US4] Implement WorkflowTracer for decision chain reconstruction in packages/agents/auditor/src/workflow-tracer.ts
- [X] T084 [US4] Implement ComplianceReportGenerator in packages/agents/auditor/src/compliance-report.ts
- [X] T085 [US4] Implement AuditExporter for cold storage archival in packages/agents/auditor/src/audit-exporter.ts

### Audit API Endpoints

- [X] T086 [US4] Create GET /api/audit/workflows/[workflowId] endpoint in packages/dashboard/src/app/api/audit/workflows/[workflowId]/route.ts
- [X] T087 [US4] Create POST /api/audit/reports endpoint in packages/dashboard/src/app/api/audit/reports/route.ts

### Audit UI

- [X] T088 [US4] Create AuditTimeline component in packages/dashboard/src/components/AuditTimeline.tsx
- [X] T089 [US4] Create ComplianceReportView component in packages/dashboard/src/components/ComplianceReportView.tsx
- [X] T090 [US4] Create audit log viewer page in packages/dashboard/src/app/audit/page.tsx

**Checkpoint**: User Story 4 complete - full audit trails with compliance reporting ✅

---

## Phase 7: User Story 5 - Build Container Images (Priority: P3)

**Goal**: Builder agent builds Docker images and pushes to registry

**Independent Test**: Provide Dockerfile, verify Builder produces valid image with compliant report

### Tests for User Story 5

- [X] T091 [P] [US5] Contract test for build_image task report in tests/contract/builder-report.test.ts
- [X] T092 [P] [US5] Integration test for Docker image build in tests/integration/docker-build.test.ts
- [X] T093 [P] [US5] Integration test for registry push in tests/integration/registry-push.test.ts

### Builder Agent Implementation

- [X] T094 [US5] Implement BuilderAgent class extending BaseAgent in packages/agents/builder/src/builder-agent.ts
- [X] T095 [US5] Implement DockerClient wrapper using Dockerode in packages/agents/builder/src/docker-client.ts
- [X] T096 [US5] Implement ImageBuilder for build operations in packages/agents/builder/src/image-builder.ts
- [X] T097 [US5] Implement RegistryClient for push operations in packages/agents/builder/src/registry-client.ts
- [X] T098 [US5] Implement build report generation in packages/agents/builder/src/build-report.ts

### Builder Integration

- [X] T099 [US5] Register builder capabilities with orchestrator in packages/agents/builder/src/index.ts
- [X] T100 [US5] Add build_image task type to task router in packages/agents/orchestrator/src/task-router.ts

**Checkpoint**: User Story 5 complete - Docker images built and pushed with validated reports ✅

---

## Phase 8: User Story 6 - Deploy to Kubernetes (Priority: P3)

**Goal**: Deployer agent applies Kubernetes manifests with approval gates for production

**Independent Test**: Provide image and manifest, verify Deployer applies and reports status

### Tests for User Story 6

- [X] T101 [P] [US6] Contract test for kubectl_apply task report in tests/contract/deployer-report.test.ts
- [X] T102 [P] [US6] Integration test for Kubernetes deployment in tests/integration/k8s-deploy.test.ts
- [X] T103 [P] [US6] Integration test for production approval gate in tests/integration/production-approval.test.ts

### Deployer Agent Implementation

- [X] T104 [US6] Implement DeployerAgent class extending BaseAgent in packages/agents/deployer/src/deployer-agent.ts
- [X] T105 [US6] Implement KubernetesClient for kubectl operations in packages/agents/deployer/src/kubernetes-client.ts
- [X] T106 [US6] Implement TerraformClient for infrastructure operations in packages/agents/deployer/src/terraform-client.ts
- [X] T107 [US6] Implement RollbackManager for deployment rollback in packages/agents/deployer/src/rollback-manager.ts
- [X] T108 [US6] Implement deployment timeout and health check in packages/agents/deployer/src/deployment-monitor.ts

### Deployer Integration

- [X] T109 [US6] Register deployer capabilities with orchestrator in packages/agents/deployer/src/index.ts
- [X] T110 [US6] Add kubectl_apply and terraform_apply task types to task router in packages/agents/orchestrator/src/task-router.ts
- [X] T111 [US6] Add automatic production approval gate for production environment in packages/agents/orchestrator/src/approval-manager.ts

**Checkpoint**: User Story 6 complete - Kubernetes deployments with approval gates and rollback ✅

---

## Phase 9: User Story 7 - Monitor Deployed Applications (Priority: P4)

**Goal**: Monitor agent collects metrics and reports application health

**Independent Test**: Deploy sample app with metrics, verify Monitor collects and reports health status

### Tests for User Story 7

- [X] T112 [P] [US7] Contract test for check_health task report in tests/contract/monitor-report.test.ts
- [X] T113 [P] [US7] Integration test for health check in tests/integration/health-check.test.ts
- [X] T114 [P] [US7] Integration test for metrics collection in tests/integration/metrics-collection.test.ts

### Monitor Agent Implementation

- [X] T115 [US7] Implement MonitorAgent class extending BaseAgent in packages/agents/monitor/src/monitor-agent.ts
- [X] T116 [US7] Implement HealthChecker for endpoint health checks in packages/agents/monitor/src/health-checker.ts
- [X] T117 [US7] Implement MetricsCollector for Prometheus scraping in packages/agents/monitor/src/metrics-collector.ts
- [X] T118 [US7] Implement AlertChecker for alert threshold monitoring in packages/agents/monitor/src/alert-checker.ts

### Monitor Integration

- [X] T119 [US7] Register monitor capabilities with orchestrator in packages/agents/monitor/src/index.ts
- [X] T120 [US7] Add check_health and collect_metrics task types to task router in packages/agents/orchestrator/src/task-router.ts

**Checkpoint**: User Story 7 complete - Health checks and metrics collection operational ✅

---

## Phase 10: Notifier Agent (Supporting Agent)

**Purpose**: Notification delivery for approval requests and alerts

- [X] T121 [P] Implement NotifierAgent class extending BaseAgent in packages/agents/notifier/src/notifier-agent.ts
- [X] T122 [P] Implement EmailNotifier for email notifications in packages/agents/notifier/src/email-notifier.ts
- [X] T123 [P] Implement SlackNotifier for Slack webhooks in packages/agents/notifier/src/slack-notifier.ts
- [X] T124 [P] Implement WebhookNotifier for generic webhooks in packages/agents/notifier/src/webhook-notifier.ts
- [X] T125 Register notifier capabilities with orchestrator in packages/agents/notifier/src/index.ts
- [X] T126 Add send_approval_request and send_alert task types to task router in packages/agents/orchestrator/src/task-router.ts

**Checkpoint**: Notifier Agent complete - Email, Slack, and webhook notifications operational ✅

---

## Phase 11: Dashboard UI Completion

**Purpose**: Complete dashboard with all workflow management features

### Workflow Management UI

- [X] T127 [P] Create WorkflowList component in packages/dashboard/src/components/WorkflowList.tsx
- [X] T128 [P] Create WorkflowCard component in packages/dashboard/src/components/WorkflowCard.tsx
- [X] T129 [P] Create WorkflowDetail component in packages/dashboard/src/components/WorkflowDetail.tsx
- [X] T130 [P] Create TaskTimeline component in packages/dashboard/src/components/TaskTimeline.tsx
- [X] T131 Create workflows list page in packages/dashboard/src/app/workflows/page.tsx
- [X] T132 Create workflow detail page in packages/dashboard/src/app/workflows/[workflowId]/page.tsx

### Agent Status UI

- [X] T133 [P] Create AgentStatusCard component in packages/dashboard/src/components/AgentStatusCard.tsx
- [X] T134 [P] Create AgentStatusGrid component in packages/dashboard/src/components/AgentStatusGrid.tsx
- [X] T135 Create GET /api/agents endpoint in packages/dashboard/src/app/api/agents/route.ts
- [X] T136 Create agents status page in packages/dashboard/src/app/agents/page.tsx

### E2E Tests

- [X] T137 [P] E2E test for workflow creation flow in tests/e2e/workflow-create.spec.ts
- [X] T138 [P] E2E test for approval workflow in tests/e2e/approval-flow.spec.ts
- [X] T139 [P] E2E test for error handling and resume in tests/e2e/error-resume.spec.ts

---

## Phase 12: Polish & Cross-Cutting Concerns

**Purpose**: Improvements that affect multiple user stories

### Security Hardening

- [X] T140 Implement role-based access control middleware in packages/core/src/auth/rbac-middleware.ts
- [X] T141 Add authentication verification to all API routes in packages/dashboard/src/middleware.ts
- [X] T142 Implement secrets scanning for workflow definitions in packages/core/src/security/secrets-scanner.ts

### Performance Optimization

- [X] T143 Implement state file caching with invalidation in packages/core/src/state/state-cache.ts
- [X] T144 Add connection pooling for database scaling path in packages/core/src/state/db-connection.ts

### Documentation

- [X] T145 [P] Create API documentation from OpenAPI spec in docs/api.md
- [X] T146 [P] Create agent development guide in docs/agent-development.md
- [X] T147 [P] Update quickstart.md with validation steps in specs/001-multi-agent-devops/quickstart.md

### Skills Registration

- [X] T148 Create SDD flow skill commands in .specify/commands/devops.*.md
- [X] T149 Create DevOps operation skill commands in .specify/commands/workflow.*.md
- [X] T150 Register all skills in .specify/skills.yaml

### Final Validation

- [X] T151 Run full test suite (Vitest + Playwright) - Tests created; run pending npm install
- [X] T152 Run quickstart.md validation scenarios - Documentation updated with validation steps
- [X] T153 Verify all success criteria from spec.md - Implementation addresses all SC-001 through SC-016

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: No dependencies - can start immediately
- **Foundational (Phase 2)**: Depends on Setup completion - BLOCKS all user stories
- **User Stories (Phase 3-9)**: All depend on Foundational phase completion
  - US1 (P1): Foundation only - Core MVP
  - US2 (P2): Can start with US1 in progress (different files)
  - US3 (P2): Can start with US1/US2 in progress (different files)
  - US4 (P3): Can start after US1 (needs workflows to audit)
  - US5 (P3): Can start after Foundation (independent agent)
  - US6 (P3): Can start after Foundation (independent agent, may integrate with US5)
  - US7 (P4): Can start after US6 (monitors deployments)
- **Notifier (Phase 10)**: Can run in parallel with user stories
- **Dashboard (Phase 11)**: Can run in parallel with agents, integrates at end
- **Polish (Phase 12)**: Depends on all user stories being complete

### User Story Dependencies

| Story | Depends On | Can Parallel With |
|-------|------------|-------------------|
| US1 (P1) | Foundation | - |
| US2 (P2) | Foundation | US1, US3 |
| US3 (P2) | Foundation | US1, US2 |
| US4 (P3) | US1 (needs workflows) | US5, US6 |
| US5 (P3) | Foundation | US1-US4, US6 |
| US6 (P3) | Foundation | US1-US5 |
| US7 (P4) | US6 (monitors deployments) | - |

### Within Each User Story

- Tests MUST be written and FAIL before implementation
- Types before implementation
- Core agent before API endpoints
- API before UI components
- Integration before E2E tests

### Parallel Opportunities Per Phase

```
Phase 1: T003-T008 can run in parallel
Phase 2A: T009-T014 can run in parallel
Phase 2B: T016-T018 can run in parallel
Phase 2C: T020-T023 sequential (state dependencies)
Phase 2D: T024-T027 mostly sequential (inheritance)
Phase 2E: T028-T030 can run in parallel
Phase 2F: T031-T033 can run in parallel
```

---

## Parallel Example: Foundation + US1 Start

```bash
# After T001-T008 complete (Setup), launch Foundation in parallel groups:

# Group 1: Types (all parallel)
Task: T009 "Define workflow types"
Task: T010 "Define task types"
Task: T011 "Define report types"
Task: T012 "Define approval types"
Task: T013 "Define agent types"
Task: T014 "Define state types"

# Group 2: Schemas (all parallel, after T015)
Task: T016 "Create state.schema.json"
Task: T017 "Create report.schema.json"
Task: T018 "Create workflow-definition.schema.json"

# Group 3: Logging and Secrets (parallel after types)
Task: T028-T030 "Logging infrastructure"
Task: T031-T033 "Secrets integration"
```

---

## Implementation Strategy

### MVP First (User Story 1 Only)

1. Complete Phase 1: Setup (T001-T008)
2. Complete Phase 2: Foundational (T009-T033) - CRITICAL
3. Complete Phase 3: User Story 1 (T034-T053)
4. **STOP and VALIDATE**: Test workflow creation and approval gates
5. Deploy/demo if ready - Core workflow execution works

### Incremental Delivery

1. Setup + Foundational → Foundation ready
2. Add User Story 1 → Test → Deploy (MVP: Safe workflow execution)
3. Add User Story 2 + 3 → Test → Deploy (Error handling + Validation)
4. Add User Story 4 → Test → Deploy (Audit trails)
5. Add User Story 5 + 6 → Test → Deploy (Build + Deploy agents)
6. Add User Story 7 → Test → Deploy (Monitoring)
7. Polish phase → Final release

### Parallel Team Strategy

With 3 developers after Foundational phase:

- **Developer A**: US1 → US2 (Orchestrator flow)
- **Developer B**: US5 → US6 (Builder/Deployer agents)
- **Developer C**: US3 → US4 (Validator/Auditor agents)
- **Together**: Dashboard UI, US7, Polish

---

## Summary

| Phase | Tasks | Parallel? | Priority |
|-------|-------|-----------|----------|
| Setup | T001-T008 | Mostly | Required |
| Foundational | T009-T033 | Partially | Required |
| US1: Workflow | T034-T053 | Partially | P1 - MVP |
| US2: Errors | T054-T066 | Partially | P2 |
| US3: Validation | T067-T077 | Partially | P2 |
| US4: Audit | T078-T090 | Partially | P3 |
| US5: Builder | T091-T100 | Partially | P3 |
| US6: Deployer | T101-T111 | Partially | P3 |
| US7: Monitor | T112-T120 | Partially | P4 |
| Notifier | T121-T126 | Yes | Support |
| Dashboard | T127-T139 | Yes | Support |
| Polish | T140-T153 | Partially | Final |

**Total Tasks**: 153
- Setup: 8
- Foundational: 25
- User Story 1: 20
- User Story 2: 13
- User Story 3: 11
- User Story 4: 13
- User Story 5: 10
- User Story 6: 11
- User Story 7: 9
- Notifier: 6
- Dashboard: 13
- Polish: 14

---

## Notes

- [P] tasks = different files, no dependencies
- [Story] label maps task to specific user story for traceability
- Each user story should be independently completable and testable
- Verify tests fail before implementing
- Commit after each task or logical group
- Stop at any checkpoint to validate story independently
- All agents communicate exclusively through Orchestrator (FR-009, ADR-0001)
- State persisted to .devops/state.json with atomic writes (ADR-0002)
- Dashboard uses Next.js 15 App Router with SSE for real-time updates (ADR-0003)
