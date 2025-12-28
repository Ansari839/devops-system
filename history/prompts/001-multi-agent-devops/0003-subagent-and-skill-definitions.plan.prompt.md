---
id: 0003
title: Subagent and Skill Definitions
stage: plan
date: 2025-12-25
surface: agent
model: claude-opus-4-5-20251101
feature: 001-multi-agent-devops
branch: 001-multi-agent-devops
user: abdullah
command: user request
labels: ["subagents", "skills", "sdd-flow", "devops-operations"]
links:
  spec: specs/001-multi-agent-devops/spec.md
  ticket: null
  adr: history/adr/0001-agent-communication-and-orchestration-architecture.md
  pr: null
files:
  - specs/001-multi-agent-devops/agents.md
  - specs/001-multi-agent-devops/skills.md
  - specs/001-multi-agent-devops/plan.md
tests:
  - N/A (planning phase)
---

## Prompt

also make subagents and skills during development or SDD flow.

## Response snapshot

Extended the implementation plan with subagent specifications and skill definitions:

**1. Agent Specifications (agents.md)**

Defined 7 specialized subagents with:
- Complete interface definitions (TypeScript)
- Capability matrices per agent
- Configuration options
- Approval requirements by environment
- Agent lifecycle (registration, heartbeat, task execution)
- Development guide for creating new agents

| Agent | Type | Key Capabilities |
|-------|------|------------------|
| Orchestrator | Core | Workflow management, message routing, approval gates |
| Builder | Optional | Docker build/push/tag operations |
| Deployer | Optional | Terraform and Kubernetes deployments |
| Validator | Core | JSON Schema validation for reports/state |
| Monitor | Optional | Health checks and metrics collection |
| Auditor | Core | Audit trail aggregation and compliance reports |
| Notifier | Optional | Approval requests and alert notifications |

**2. Skill Definitions (skills.md)**

Defined 3 categories of slash commands:

- **SDD Flow Skills** (5): `/devops.specify`, `/devops.plan`, `/devops.tasks`, `/devops.implement`, `/devops.validate`
- **DevOps Operations Skills** (12): `/workflow.*`, `/approval.*`, `/agent.status`, `/audit.*`
- **Build & Deploy Skills** (6): `/build.image`, `/deploy.*`, `/monitor.*`

Included:
- YAML configuration format
- Parameter documentation
- Usage examples
- Skill registration mechanism

**3. Plan Updates**

Updated plan.md with:
- New documentation structure including agents.md and skills.md
- Subagents summary table with responsibilities
- Skills summary tables organized by category
- Cross-references to ADR-0001 for agent communication

## Outcome

- Impact: High - Complete subagent and skill specifications for implementation
- Tests: N/A (planning phase)
- Files: 2 new files (agents.md, skills.md), 1 updated (plan.md)
- Next prompts: /sp.tasks to generate implementation tasks for agents and skills
- Reflection: Skills align with SDD-RI methodology; agent specs provide clear contracts for implementation

## Evaluation notes (flywheel)

- Failure modes observed: None
- Graders run and results (PASS/FAIL): N/A (documentation phase)
- Prompt variant (if applicable): User-initiated enhancement request
- Next experiment (smallest change to try): Consider generating skill command files (.specify/commands/) during /sp.tasks
