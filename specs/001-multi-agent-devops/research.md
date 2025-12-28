# Research: Agentic DevOps System

**Branch**: `001-multi-agent-devops` | **Date**: 2025-12-25

## Overview

This document consolidates research findings for implementing the Multi-Agent DevOps Orchestration system. Each section addresses a technical decision point, the chosen approach, rationale, and alternatives considered.

---

## 1. Agent Communication Pattern

### Decision
**Hub-and-Spoke via Orchestrator**: All agents communicate exclusively through the Orchestrator agent. No direct agent-to-agent communication.

### Rationale
- **Constitution Compliance**: FR-009 mandates "Agents MUST communicate only through the Orchestrator"
- **Auditability**: Single point of coordination ensures complete audit trail
- **Safety**: Orchestrator can enforce approval gates before forwarding tasks
- **Simplicity**: Avoids complex mesh networking and race conditions

### Alternatives Considered

| Alternative | Why Rejected |
|-------------|--------------|
| Direct agent-to-agent messaging | Violates FR-009; harder to audit; no central approval control |
| Event bus (Kafka/RabbitMQ) | Adds infrastructure complexity; harder to guarantee ordering and approval gates |
| Peer-to-peer mesh | Complexity explosion with 7 agents; audit trail fragmentation |

### Implementation
```typescript
// Agent base class - all communication via Orchestrator
interface AgentMessage {
  from: AgentType;
  to: AgentType;
  taskId: string;
  payload: unknown;
  timestamp: string;
}

// Orchestrator routes all messages
class Orchestrator {
  async routeMessage(msg: AgentMessage): Promise<void> {
    await this.validateApproval(msg);
    await this.logToAudit(msg);
    await this.forwardToAgent(msg.to, msg);
  }
}
```

---

## 2. State Persistence Strategy

### Decision
**File-based JSON with atomic writes**: State persisted to `.devops/state.json` with atomic file operations using write-rename pattern.

### Rationale
- **Constitution Compliance**: State updates within 1 second (SC-014); atomic and consistent (FR-016)
- **Simplicity**: No database infrastructure required for v1
- **Portability**: State file can be version-controlled or backed up easily
- **Recoverability**: JSON is human-readable for debugging

### Alternatives Considered

| Alternative | Why Rejected |
|-------------|--------------|
| SQLite | Adds dependency; overkill for single-tenant v1 |
| MongoDB | Infrastructure complexity; network dependency |
| Redis | Volatile by default; requires persistence config |

### Implementation
```typescript
// Atomic write pattern using Node.js fs
import { writeFile, rename } from 'fs/promises';
import { randomUUID } from 'crypto';

async function atomicWrite(path: string, data: object): Promise<void> {
  const tempPath = `${path}.${randomUUID()}.tmp`;
  await writeFile(tempPath, JSON.stringify(data, null, 2));
  await rename(tempPath, path); // Atomic on POSIX systems
}
```

### Scaling Path
For future multi-tenant or high-concurrency needs:
1. Add file locking with `proper-lockfile`
2. Migrate to SQLite with WAL mode
3. Upgrade to MongoDB/PostgreSQL with transactions

---

## 3. Docker Integration

### Decision
**Dockerode library**: Use Dockerode (v4.x) for Docker Engine API interactions via Unix socket.

### Rationale
- **Official Node.js binding**: High reputation, 94.2 benchmark score on context7
- **Promise + callback support**: Flexible async patterns
- **Stream handling**: Native support for build logs and container output
- **Maintained**: Active development, Docker API compatibility

### Alternatives Considered

| Alternative | Why Rejected |
|-------------|--------------|
| Docker Node SDK (@docker/node-sdk) | Newer, less battle-tested (82.8 score) |
| Shell exec `docker` CLI | Parsing stdout is fragile; no structured API |
| Kubernetes-only | Doesn't support local dev/test workflows |

### Implementation
```typescript
import Docker from 'dockerode';

const docker = new Docker({ socketPath: '/var/run/docker.sock' });

// Build image with progress tracking
async function buildImage(context: string, tag: string): Promise<void> {
  const stream = await docker.buildImage(context, { t: tag });

  await new Promise((resolve, reject) => {
    docker.modem.followProgress(stream, (err, res) => {
      err ? reject(err) : resolve(res);
    }, (event) => {
      if (event.stream) process.stdout.write(event.stream);
    });
  });
}
```

---

## 4. Dashboard Framework

### Decision
**Next.js 15 with App Router**: Server components, API routes, and real-time updates via Server-Sent Events.

### Rationale
- **Modern React patterns**: Server Components reduce client bundle
- **API Routes**: Built-in backend for dashboard API (no separate server)
- **High benchmark score**: 90.4 on context7, 92.5 for App Router docs
- **Constitution compliance**: Dashboard agent needs real-time state visibility

### Alternatives Considered

| Alternative | Why Rejected |
|-------------|--------------|
| Express + React SPA | More infrastructure; no server components |
| Remix | Less ecosystem support; smaller community |
| SvelteKit | Team familiarity with React ecosystem |

### Implementation
```typescript
// app/api/workflows/route.ts - API Route Handler
import { NextRequest, NextResponse } from 'next/server';
import { readState } from '@/lib/state';

export async function GET(request: NextRequest) {
  const state = await readState();
  return NextResponse.json(state.workflows);
}

// app/api/workflows/stream/route.ts - SSE for real-time updates
export async function GET(request: NextRequest) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const interval = setInterval(async () => {
        const state = await readState();
        controller.enqueue(
          encoder.encode(`data: ${JSON.stringify(state)}\n\n`)
        );
      }, 1000);

      request.signal.addEventListener('abort', () => clearInterval(interval));
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
    }
  });
}
```

---

## 5. Schema Validation

### Decision
**Ajv with JSON Schema Draft-07**: Validate all reports and state against JSON schemas.

### Rationale
- **Constitution Compliance**: FR-014, FR-015, FR-016 require schema validation
- **Performance**: Ajv is the fastest JSON Schema validator for Node.js
- **Standards-based**: JSON Schema is portable and tooling-rich
- **Already defined**: Constitution provides state.schema.json and report.schema.json

### Implementation
```typescript
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const ajv = new Ajv({ allErrors: true });
addFormats(ajv); // Adds date-time, uri, etc.

// Pre-compile schemas for performance
const validateReport = ajv.compile(reportSchema);
const validateState = ajv.compile(stateSchema);

function validateAgentReport(report: unknown): ValidationResult {
  const valid = validateReport(report);
  return {
    valid,
    errors: valid ? null : validateReport.errors
  };
}
```

---

## 6. Secrets Management

### Decision
**node-vault for HashiCorp Vault**: Primary secrets integration with fallback to environment variables for local dev.

### Rationale
- **Constitution Compliance**: FR-022 mandates Vault or Secrets Manager
- **Enterprise standard**: Vault is widely adopted for production secrets
- **Dynamic secrets**: Supports short-lived credentials for enhanced security

### Alternatives Considered

| Alternative | Why Rejected |
|-------------|--------------|
| AWS Secrets Manager only | Vendor lock-in; not all users on AWS |
| GCP Secret Manager only | Vendor lock-in; not all users on GCP |
| dotenv files | Violates FR-022; secrets in plaintext |

### Implementation
```typescript
import vault from 'node-vault';

const vaultClient = vault({
  endpoint: process.env.VAULT_ADDR,
  token: process.env.VAULT_TOKEN
});

async function getSecret(path: string): Promise<string> {
  if (process.env.NODE_ENV === 'development') {
    return process.env[path] || '';
  }

  const result = await vaultClient.read(`secret/data/${path}`);
  return result.data.data.value;
}
```

---

## 7. Logging Strategy

### Decision
**Pino for structured logging → ELK Stack**: JSON logs with correlation IDs shipped to Elasticsearch.

### Rationale
- **Performance**: Pino is fastest Node.js logger (10x faster than Winston)
- **Structured**: JSON format integrates directly with Logstash
- **Constitution Compliance**: FR-017, FR-018 require contextual logging

### Implementation
```typescript
import pino from 'pino';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  formatters: {
    level: (label) => ({ level: label })
  },
  base: {
    service: 'devops-orchestrator',
    version: process.env.APP_VERSION
  }
});

// Child logger with workflow context
function getWorkflowLogger(workflowId: string, taskId: string) {
  return logger.child({ workflowId, taskId });
}
```

---

## 8. Agent Sequencing Strategy

### Decision
**Configurable per workflow with sensible defaults**: Workflow definitions specify agent sequence; Orchestrator enforces order.

### Rationale
- **Flexibility**: Different workflows need different agent combinations
- **Predictability**: Sequence is defined upfront, not dynamic at runtime
- **Constitution Compliance**: FR-009a/FR-009b distinguish core vs optional agents

### Default Sequence
```
1. Orchestrator (always) - workflow initialization
2. Builder (optional) - if build tasks present
3. Deployer (optional) - if deploy tasks present
4. Validator (always) - validates all reports
5. Monitor (optional) - if monitoring required
6. Auditor (always) - aggregates audit trail
7. Notifier (optional) - sends completion notification
```

### Implementation
```typescript
interface WorkflowDefinition {
  id: string;
  name: string;
  agents: AgentType[]; // Sequence order
  tasks: TaskDefinition[];
  approvalGates: ApprovalGate[];
}

// Core agents are always included
const CORE_AGENTS: AgentType[] = ['orchestrator', 'validator', 'auditor'];

function resolveAgentSequence(workflow: WorkflowDefinition): AgentType[] {
  const optional = workflow.agents.filter(a => !CORE_AGENTS.includes(a));
  return [...CORE_AGENTS.slice(0, 1), ...optional, ...CORE_AGENTS.slice(1)];
}
```

---

## 9. Error Handling & Retry Policy

### Decision
**Immediate pause on non-transient errors; configurable retry for transient**: Aligns with constitution retry policy table.

### Rationale
- **Safety First**: Non-transient errors require human judgment
- **Constitution Compliance**: Explicit retry categories in constitution

### Implementation
```typescript
const RETRY_POLICIES: Record<string, RetryPolicy> = {
  'NETWORK_TIMEOUT': { maxRetries: 3, backoff: [1000, 2000, 4000] },
  'RATE_LIMIT_429': { maxRetries: 5, backoff: 'retry-after-header' },
  'SERVICE_UNAVAILABLE_503': { maxRetries: 3, backoff: [5000, 10000, 20000] }
};

async function executeWithRetry<T>(
  fn: () => Promise<T>,
  errorCode: string
): Promise<T> {
  const policy = RETRY_POLICIES[errorCode];
  if (!policy) throw new Error(`Non-transient error: ${errorCode}`);

  for (let attempt = 0; attempt <= policy.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      if (attempt === policy.maxRetries) throw err;
      await sleep(policy.backoff[attempt]);
    }
  }
  throw new Error('Unreachable');
}
```

---

## 10. Approval Gate Implementation

### Decision
**Database-agnostic approval queue with polling**: Approvals stored in state.json; dashboard polls for pending approvals.

### Rationale
- **Simplicity**: No additional infrastructure (message queue)
- **Auditability**: Approvals are part of workflow state
- **Constitution Compliance**: SC-015 requires 30-second notification delivery

### Implementation
```typescript
interface Approval {
  id: string;
  workflowId: string;
  taskId: string;
  requiredRole: 'orchestrator_approver' | 'operator';
  requestedAt: string;
  decision?: 'approved' | 'rejected';
  decidedBy?: string;
  decidedAt?: string;
  comments?: string;
}

class ApprovalGate {
  async requestApproval(approval: Omit<Approval, 'id'>): Promise<string> {
    const id = randomUUID();
    await this.stateManager.addPendingApproval({ id, ...approval });
    await this.notifier.sendApprovalRequest({ id, ...approval });
    return id;
  }

  async waitForApproval(approvalId: string): Promise<Approval> {
    // Poll state until decision is made
    while (true) {
      const approval = await this.stateManager.getApproval(approvalId);
      if (approval.decision) return approval;
      await sleep(1000);
    }
  }
}
```

---

## Summary of Technology Choices

| Component | Technology | Version | Rationale |
|-----------|------------|---------|-----------|
| Runtime | Node.js | 22 LTS | Long-term support, modern ES features |
| Docker SDK | Dockerode | 4.x | Best Node.js Docker binding (94.2 score) |
| Dashboard | Next.js | 15+ | App Router, SSE, server components |
| Validation | Ajv | 8.x | Fastest JSON Schema validator |
| Logging | Pino | 9.x | Fastest structured logger |
| Secrets | node-vault | 0.10.x | Vault integration |
| Testing | Vitest | 2.x | Fast, ESM-native |
| E2E Testing | Playwright | 1.x | Cross-browser, reliable |

---

## ADR Candidates

The following decisions are architecturally significant and may warrant ADR documentation:

1. **Agent Communication Pattern** - Hub-and-spoke via Orchestrator impacts all inter-agent communication
2. **State Persistence Strategy** - File-based JSON affects scaling and recovery
3. **Approval Gate Implementation** - Polling vs push affects latency and complexity

*Run `/sp.adr <decision-title>` to document any of these decisions.*
