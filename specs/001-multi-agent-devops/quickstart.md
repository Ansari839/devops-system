# Quickstart: Agentic DevOps System

**Branch**: `001-multi-agent-devops` | **Date**: 2025-12-25

## Prerequisites

- **Node.js**: v22.x LTS
- **Docker**: v24+ with Docker Compose
- **Git**: v2.40+
- **Optional**: Kubernetes cluster (for deployment testing)
- **Optional**: HashiCorp Vault (for production secrets)

## Quick Setup (5 minutes)

### 1. Clone and Install

```bash
# Clone the repository
git clone <repo-url>
cd devops-system

# Install dependencies
npm install

# Setup development environment
npm run setup:dev
```

### 2. Initialize DevOps State

```bash
# Create .devops directory structure
mkdir -p .devops/schemas .devops/examples

# Initialize empty state
cat > .devops/state.json << 'EOF'
{
  "version": "1.0.0",
  "lastUpdated": "2025-12-25T00:00:00.000Z",
  "workflows": {},
  "tasks": {},
  "approvals": {},
  "agents": {},
  "locks": {}
}
EOF

# Copy schemas from constitution
npm run setup:schemas
```

### 3. Configure Roles (Development)

```bash
# Create development roles
cat > .devops/roles.json << 'EOF'
{
  "users": {
    "dev-user": {
      "role": "orchestrator_approver",
      "email": "dev@localhost"
    }
  },
  "defaultRole": "operator"
}
EOF
```

### 4. Start Development Server

```bash
# Start all services (agents + dashboard)
npm run dev

# Dashboard available at http://localhost:3000
# API available at http://localhost:3000/api
```

## Project Structure Overview

```
devops-system/
├── packages/
│   ├── core/              # Shared types, schemas, utilities
│   ├── agents/            # Agent implementations
│   │   ├── orchestrator/  # Workflow coordination
│   │   ├── builder/       # Docker builds
│   │   ├── deployer/      # K8s/Terraform deployments
│   │   ├── validator/     # Schema validation
│   │   ├── monitor/       # Metrics collection
│   │   ├── auditor/       # Audit aggregation
│   │   └── notifier/      # Notifications
│   └── dashboard/         # Next.js UI
├── .devops/
│   ├── state.json         # Workflow state
│   ├── schemas/           # JSON schemas
│   └── roles.json         # User roles
└── tests/                 # Integration tests
```

## Running Your First Workflow

### 1. Create a Sample Workflow

```bash
# Using the CLI
npm run workflow:create -- \
  --name "test-build-deploy" \
  --environment sandbox \
  --tasks "build_image,kubectl_apply"
```

Or via the dashboard:

1. Navigate to http://localhost:3000/workflows
2. Click "New Workflow"
3. Select environment: `sandbox`
4. Add tasks: Build Image → Deploy to K8s
5. Click "Create"

### 2. Start the Workflow

```bash
# Using the CLI
npm run workflow:start -- --id <workflow-id>
```

Or click "Start" in the dashboard.

### 3. Monitor Progress

- **Dashboard**: Real-time updates at `/workflows/<id>`
- **Logs**: `npm run logs:follow`
- **State**: `cat .devops/state.json | jq '.workflows["<id>"]'`

## Development Commands

| Command | Description |
|---------|-------------|
| `npm run dev` | Start all services in development mode |
| `npm run dev:agents` | Start agents only |
| `npm run dev:dashboard` | Start dashboard only |
| `npm run test` | Run all tests |
| `npm run test:unit` | Run unit tests |
| `npm run test:integration` | Run integration tests |
| `npm run test:e2e` | Run Playwright E2E tests |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript type checking |
| `npm run build` | Build all packages |

## Environment Variables

Create `.env.local` for development:

```bash
# Core settings
NODE_ENV=development
LOG_LEVEL=debug

# Dashboard
NEXT_PUBLIC_API_URL=http://localhost:3000/api

# Docker (optional - uses local socket by default)
# DOCKER_HOST=tcp://localhost:2375

# Vault (optional - uses env vars in dev)
# VAULT_ADDR=http://localhost:8200
# VAULT_TOKEN=dev-token

# Kubernetes (optional)
# KUBECONFIG=~/.kube/config
```

## Testing Agents Individually

Each agent can be tested in isolation:

```bash
# Test Builder agent
npm run agent:builder -- --task build_image \
  --input '{"dockerfile": "./Dockerfile", "tag": "test:latest"}'

# Test Validator agent
npm run agent:validator -- --task validate_report \
  --input '{"reportPath": "./test-report.json"}'

# Test with mock orchestrator
npm run test:agent -- --agent builder --mock-orchestrator
```

## Sandbox Environment

For safe testing, all agents run in sandbox mode by default:

```bash
# Verify sandbox mode
npm run env:check

# Output:
# Environment: sandbox
# Production access: BLOCKED
# Docker socket: /var/run/docker.sock (sandboxed)
# Kubernetes: minikube (if available)
```

## Common Issues

### Docker Socket Permission

```bash
# Add user to docker group
sudo usermod -aG docker $USER
newgrp docker
```

### Port Already in Use

```bash
# Find and kill process on port 3000
lsof -i :3000 | grep LISTEN | awk '{print $2}' | xargs kill
```

### State File Corruption

```bash
# Reset state (development only!)
npm run state:reset

# Or manually:
rm .devops/state.json
npm run setup:dev
```

## Validation Steps

Before considering the system ready, verify these checkpoints:

### 1. API Health Check

```bash
# Verify API is responding
curl http://localhost:3000/api/workflows
# Expected: {"workflows":[],"total":0,"limit":50,"offset":0}

curl http://localhost:3000/api/agents
# Expected: {"agents":[],"stats":{"total":0,"idle":0,"busy":0,"offline":0,"error":0}}
```

### 2. Create and Execute a Workflow

```bash
# Create a sandbox workflow
curl -X POST http://localhost:3000/api/workflows \
  -H "Content-Type: application/json" \
  -H "x-user-id: dev-user" \
  -d '{
    "name": "quickstart-test",
    "environment": "sandbox",
    "branch": "main",
    "tasks": [
      {
        "agent": "builder",
        "type": "build_image",
        "inputs": {"dockerfile": "./Dockerfile", "tag": "test:latest"}
      }
    ]
  }'

# Start the workflow (use the returned workflow ID)
curl -X POST http://localhost:3000/api/workflows/<workflow-id>/start \
  -H "x-user-id: dev-user"
```

### 3. Verify Dashboard Pages

Navigate to each page and verify it loads:

- http://localhost:3000 - Dashboard home
- http://localhost:3000/workflows - Workflow list
- http://localhost:3000/approvals - Approval queue
- http://localhost:3000/agents - Agent status
- http://localhost:3000/audit - Audit logs

### 4. Run Test Suite

```bash
# Unit and integration tests
npm run test

# E2E tests (requires dev server running)
npm run test:e2e

# Type checking
npm run typecheck

# Linting
npm run lint
```

### 5. Verify State Persistence

```bash
# Check state file is being updated
cat .devops/state.json | jq '.'

# Verify workflows are persisted
cat .devops/state.json | jq '.workflows | keys'
```

### 6. Check Approval Gate Flow

```bash
# Create a production workflow (requires approval)
curl -X POST http://localhost:3000/api/workflows \
  -H "Content-Type: application/json" \
  -H "x-user-id: dev-user" \
  -d '{
    "name": "production-deploy-test",
    "environment": "production",
    "branch": "main",
    "tasks": [
      {
        "agent": "deployer",
        "type": "kubectl_apply",
        "inputs": {"manifest": "k8s/deployment.yaml"},
        "requiresApproval": true
      }
    ]
  }'

# Start and verify it creates an approval
curl -X POST http://localhost:3000/api/workflows/<workflow-id>/start \
  -H "x-user-id: dev-user"

# Check for pending approvals
curl http://localhost:3000/api/approvals
```

## Next Steps

1. **Read the Spec**: `specs/001-multi-agent-devops/spec.md`
2. **Understand the Data Model**: `specs/001-multi-agent-devops/data-model.md`
3. **Review API Contracts**: `specs/001-multi-agent-devops/contracts/openapi.yaml`
4. **API Documentation**: `docs/api.md`
5. **Agent Development Guide**: `docs/agent-development.md`
6. **Check Research Decisions**: `specs/001-multi-agent-devops/research.md`

## Getting Help

- **Documentation**: `specs/001-multi-agent-devops/`
- **Constitution**: `.specify/memory/constitution.md`
- **Issues**: Report via GitHub Issues
