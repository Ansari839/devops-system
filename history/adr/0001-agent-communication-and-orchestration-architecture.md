# ADR-0001: Agent Communication and Orchestration Architecture

> **Scope**: Document decision clusters, not individual technology choices. Group related decisions that work together (e.g., "Frontend Stack" not separate ADRs for framework, styling, deployment).

- **Status:** Accepted
- **Date:** 2025-12-25
- **Feature:** 001-multi-agent-devops
- **Context:** The Agentic DevOps System requires 7 specialized agents (Orchestrator, Builder, Deployer, Validator, Monitor, Auditor, Notifier) to coordinate workflow execution while maintaining safety guarantees, auditability, and human oversight. The communication pattern between agents fundamentally shapes system behavior, security posture, and operational complexity.

## Decision

**Hub-and-Spoke Architecture via Central Orchestrator**

All inter-agent communication flows exclusively through the Orchestrator agent:

- **Communication Pattern**: Hub-and-spoke (no direct agent-to-agent messaging)
- **Routing**: Orchestrator validates, logs, and forwards all messages
- **Sequencing**: Configurable per-workflow with core agents always included
- **Approval Gates**: Orchestrator enforces human approval checkpoints before proceeding
- **Core Agents**: Orchestrator, Validator, Auditor (mandatory in every workflow)
- **Optional Agents**: Builder, Deployer, Monitor, Notifier (per workflow definition)

## Consequences

### Positive

- **Constitution Compliance**: Directly satisfies FR-009 ("Agents MUST communicate only through the Orchestrator")
- **Complete Audit Trail**: Single coordination point captures every inter-agent interaction
- **Safety Enforcement**: Orchestrator can block unauthorized actions before forwarding
- **Approval Control**: Natural integration point for human-in-the-loop gates
- **Simplified Debugging**: All communication flows through one component
- **Predictable Ordering**: No race conditions between agents

### Negative

- **Single Point of Failure**: Orchestrator unavailability halts all workflows
- **Bottleneck Risk**: High-throughput scenarios may stress Orchestrator
- **Latency Overhead**: Every message requires Orchestrator hop
- **Complexity in Orchestrator**: Central component becomes complex over time
- **Testing Complexity**: Integration tests require Orchestrator mocking

## Alternatives Considered

### Alternative A: Event Bus (Kafka/RabbitMQ)

- **Approach**: Agents publish/subscribe to topics; loose coupling via message broker
- **Why Rejected**:
  - Adds infrastructure complexity (broker deployment, monitoring)
  - Harder to guarantee message ordering for approval gates
  - Audit trail fragmented across topics
  - Does not naturally enforce central approval control
  - Violates constitution requirement FR-009

### Alternative B: Peer-to-Peer Mesh

- **Approach**: Agents communicate directly with each other as needed
- **Why Rejected**:
  - Complexity explosion: 7 agents = 42 potential communication channels
  - Audit trail scattered across agents
  - No central point for approval enforcement
  - Race conditions between concurrent agent operations
  - Directly violates FR-009

### Alternative C: Hybrid (Orchestrator + Event Bus)

- **Approach**: Orchestrator for control flow; event bus for status updates
- **Why Rejected**:
  - Added complexity without proportional benefit
  - Split audit trail (control in Orchestrator, events in bus)
  - Unclear responsibility boundaries
  - Overkill for single-tenant v1 requirements

## References

- Feature Spec: [specs/001-multi-agent-devops/spec.md](../../specs/001-multi-agent-devops/spec.md)
- Implementation Plan: [specs/001-multi-agent-devops/plan.md](../../specs/001-multi-agent-devops/plan.md)
- Research Notes: [specs/001-multi-agent-devops/research.md](../../specs/001-multi-agent-devops/research.md) (Sections 1, 8, 10)
- Related ADRs: ADR-0002 (State Persistence)
- Evaluator Evidence: Constitution Check PASS in plan.md (FR-009, FR-009a, FR-009b)
