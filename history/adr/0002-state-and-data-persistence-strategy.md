# ADR-0002: State and Data Persistence Strategy

> **Scope**: Document decision clusters, not individual technology choices. Group related decisions that work together (e.g., "Frontend Stack" not separate ADRs for framework, styling, deployment).

- **Status:** Accepted
- **Date:** 2025-12-25
- **Feature:** 001-multi-agent-devops
- **Context:** The Agentic DevOps System requires persistent state to track workflows, tasks, approvals, and agent status. State must survive restarts, support atomic updates, enable recovery after failures, and provide a foundation for audit trails. The persistence strategy affects scalability, operational complexity, and debugging capabilities.

## Decision

**File-Based JSON State with Schema Validation**

All workflow state is persisted to `.devops/state.json` with the following characteristics:

- **Storage Format**: Single JSON file with structured schema
- **Write Pattern**: Atomic writes using write-rename pattern (POSIX atomic)
- **Validation**: Ajv with JSON Schema Draft-07 for all state mutations
- **Approval Storage**: Approvals stored inline with workflow state (database-agnostic)
- **Scaling Path**: Defined migration path to SQLite → MongoDB/PostgreSQL

### Components

| Component | Technology | Purpose |
|-----------|------------|---------|
| State File | `.devops/state.json` | Primary workflow/task/approval storage |
| State Schema | `state.schema.json` | Validation before persistence |
| Report Schema | `report.schema.json` | Agent report validation |
| Validator | Ajv 8.x | Schema validation engine |
| Atomic Writes | Node.js fs + rename | Data integrity guarantee |

## Consequences

### Positive

- **Constitution Compliance**: Meets SC-014 (state updates < 1 second), FR-016 (atomic updates)
- **Zero Infrastructure**: No database deployment, connection management, or migrations
- **Human Readable**: JSON is inspectable for debugging and manual recovery
- **Version Control Friendly**: State file can be committed for reproducibility testing
- **Portable**: No external dependencies; works in any environment
- **Deterministic**: No database timing variations; predictable for testing

### Negative

- **Concurrency Limits**: File locking required for concurrent workflow updates
- **Scaling Ceiling**: Single file becomes bottleneck at high workflow volume
- **No Query Optimization**: Full file read for any query; no indexes
- **Memory Pressure**: Large state files loaded entirely into memory
- **Single Tenant Only**: Multi-tenant requires separate state files or migration

## Alternatives Considered

### Alternative A: SQLite with WAL Mode

- **Approach**: Embedded database with write-ahead logging for concurrent access
- **Why Rejected for v1**:
  - Adds dependency complexity
  - Overkill for single-tenant, low-volume v1
  - File-based state sufficient for 10 concurrent workflows (SC-016)
- **Future Consideration**: First scaling step when file locks become bottleneck

### Alternative B: MongoDB

- **Approach**: Document database for flexible schema and horizontal scaling
- **Why Rejected for v1**:
  - Infrastructure overhead (deployment, monitoring, backups)
  - Network dependency introduces failure modes
  - Operational complexity for small team
- **Future Consideration**: Multi-tenant or high-volume production

### Alternative C: Redis

- **Approach**: In-memory store with persistence for low-latency state access
- **Why Rejected**:
  - Volatile by default; persistence configuration complexity
  - Infrastructure overhead
  - Memory constraints for large workflow histories

### Alternative D: PostgreSQL

- **Approach**: Full relational database with ACID guarantees
- **Why Rejected for v1**:
  - Maximum infrastructure overhead
  - Schema migrations required
  - Operational complexity far exceeds v1 needs
- **Future Consideration**: Enterprise-scale multi-tenant deployment

## Scaling Path

When v1 limits are reached (file locking contention, memory pressure):

1. **Step 1**: Add `proper-lockfile` for safe concurrent access
2. **Step 2**: Migrate to SQLite with WAL mode (minimal code changes)
3. **Step 3**: Migrate to MongoDB/PostgreSQL for multi-tenant (schema preserved)

## References

- Feature Spec: [specs/001-multi-agent-devops/spec.md](../../specs/001-multi-agent-devops/spec.md)
- Implementation Plan: [specs/001-multi-agent-devops/plan.md](../../specs/001-multi-agent-devops/plan.md)
- Research Notes: [specs/001-multi-agent-devops/research.md](../../specs/001-multi-agent-devops/research.md) (Sections 2, 5, 10)
- Related ADRs: ADR-0001 (Agent Communication)
- Evaluator Evidence: Constitution Check PASS in plan.md (SC-014, FR-016)
