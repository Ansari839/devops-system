# ADR-0003: Dashboard Technology Stack

> **Scope**: Document decision clusters, not individual technology choices. Group related decisions that work together (e.g., "Frontend Stack" not separate ADRs for framework, styling, deployment).

- **Status:** Accepted
- **Date:** 2025-12-25
- **Feature:** 001-multi-agent-devops
- **Context:** The Agentic DevOps System requires a dashboard for workflow management, approval handling, and audit log viewing. The dashboard must provide real-time state visibility, integrate with the agent APIs, and support the approval workflow for human-in-the-loop operations. The technology stack impacts developer velocity, operational capabilities, and long-term maintainability.

## Decision

**Next.js 15 with App Router and Server-Sent Events**

The dashboard is built as a Next.js application using the App Router architecture:

- **Framework**: Next.js 15+ (App Router)
- **Rendering**: React Server Components for reduced client bundle
- **API Layer**: Next.js Route Handlers (no separate backend server)
- **Real-Time**: Server-Sent Events (SSE) for live state updates
- **Styling**: Tailwind CSS v3 (assumed, standard pairing)
- **Testing**: Playwright for E2E, Vitest for component tests

### Architecture

```
packages/dashboard/
├── src/app/                    # App Router
│   ├── api/                    # Route Handlers
│   │   ├── workflows/route.ts  # CRUD operations
│   │   ├── approvals/route.ts  # Approval decisions
│   │   └── state/stream/route.ts # SSE endpoint
│   ├── workflows/              # Workflow pages
│   ├── approvals/              # Approval queue
│   └── audit/                  # Audit viewer
├── src/components/             # React components
└── src/lib/                    # Utilities
```

## Consequences

### Positive

- **Single Deployment Unit**: No separate API server; Route Handlers provide backend
- **Modern React Patterns**: Server Components reduce JS shipped to client
- **Real-Time Ready**: SSE implementation straightforward with Route Handlers
- **Strong TypeScript**: End-to-end type safety from API to components
- **High Benchmark Score**: 90.4 (context7); excellent documentation quality
- **Ecosystem**: Large component library ecosystem (shadcn/ui, etc.)
- **Constitution Compliance**: Supports SC-015 (30-second notification delivery) via SSE

### Negative

- **Framework Coupling**: Significant effort to migrate away from Next.js
- **Learning Curve**: App Router patterns differ from traditional React
- **SSE Limitations**: No bidirectional communication (vs WebSockets)
- **Vercel Optimization**: Some features optimized for Vercel deployment
- **Bundle Size**: Framework overhead for simple dashboards

## Alternatives Considered

### Alternative A: Express + React SPA

- **Stack**: Express.js backend, Create React App or Vite frontend
- **Why Rejected**:
  - Two deployment units to manage
  - No server component benefits
  - More infrastructure complexity
  - CORS configuration required
  - Separate API documentation needed

### Alternative B: Remix

- **Stack**: Remix with nested routes and loaders
- **Why Rejected**:
  - Smaller ecosystem than Next.js
  - Less documentation coverage (context7 lower scores)
  - Team familiarity with React/Next.js ecosystem
  - Fewer UI component libraries

### Alternative C: SvelteKit

- **Stack**: SvelteKit with server-side rendering
- **Why Rejected**:
  - Different paradigm from React (team retraining)
  - Smaller component ecosystem
  - Less enterprise adoption
  - Breaking from established team skills

### Alternative D: WebSockets (instead of SSE)

- **Approach**: Full bidirectional communication for real-time
- **Why Rejected**:
  - Overkill for unidirectional state updates
  - More complex connection management
  - SSE sufficient for dashboard polling pattern
  - SSE reconnects automatically on disconnect

## References

- Feature Spec: [specs/001-multi-agent-devops/spec.md](../../specs/001-multi-agent-devops/spec.md)
- Implementation Plan: [specs/001-multi-agent-devops/plan.md](../../specs/001-multi-agent-devops/plan.md)
- Research Notes: [specs/001-multi-agent-devops/research.md](../../specs/001-multi-agent-devops/research.md) (Section 4)
- API Contract: [specs/001-multi-agent-devops/contracts/openapi.yaml](../../specs/001-multi-agent-devops/contracts/openapi.yaml)
- Related ADRs: ADR-0002 (State Persistence - state.json feeds dashboard)
- Evaluator Evidence: Context7 benchmark 90.4 for Next.js, 92.5 for App Router docs
