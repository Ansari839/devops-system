# Agent Development Guide

This guide covers how to develop custom agents for the Agentic DevOps System.

## Overview

Agents are specialized components that handle specific DevOps tasks. Each agent:
- Has a specific domain (building, deploying, monitoring, etc.)
- Processes tasks assigned by the Orchestrator
- Reports results back through the event system
- Maintains heartbeat for health monitoring

## Agent Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                      Orchestrator                            │
│  - Task assignment, workflow coordination, state management │
└─────────────────────────────────────────────────────────────┘
         │                    │                    │
    ┌────┴────┐          ┌────┴────┐          ┌────┴────┐
    │ Builder │          │Deployer │          │ Monitor │
    └─────────┘          └─────────┘          └─────────┘
```

## Creating a New Agent

### 1. Implement the BaseAgent Interface

```typescript
import { BaseAgent, type Task, type Report } from '@devops/core';

export class MyCustomAgent extends BaseAgent {
  readonly type = 'custom' as const;

  constructor() {
    super({
      taskTimeoutMs: 300000, // 5 minutes
      maxConcurrency: 1,
      retryPolicy: {
        maxRetries: 3,
        backoffMs: [1000, 2000, 4000],
        retryableCodes: ['NETWORK_TIMEOUT']
      }
    });
  }

  // Define capabilities this agent can handle
  get capabilities(): TaskType[] {
    return ['custom_task_1', 'custom_task_2'];
  }

  // Handle task execution
  async executeTask(task: Task): Promise<Report> {
    const startTime = Date.now();

    try {
      // Your task logic here
      const result = await this.doWork(task.inputs);

      return {
        taskId: task.id,
        agent: this.type,
        status: 'success',
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        inputs: task.inputs,
        outputs: result,
        errors: [],
        metrics: { cpuPercent: 0, memoryMb: 0 },
        schemaVersion: '1.0.0'
      };
    } catch (error) {
      return {
        taskId: task.id,
        agent: this.type,
        status: 'failure',
        startedAt: new Date(startTime).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        inputs: task.inputs,
        outputs: {},
        errors: [{
          code: 'EXECUTION_ERROR',
          message: error.message,
          recoverable: this.isRecoverable(error)
        }],
        metrics: {},
        schemaVersion: '1.0.0'
      };
    }
  }
}
```

### 2. Define Task Types

Add your task types to the core types:

```typescript
// packages/core/src/types/task.ts

export type TaskType =
  | 'build_image'
  | 'push_image'
  // ... existing types
  | 'custom_task_1'  // Add your new types
  | 'custom_task_2';
```

### 3. Register the Agent

```typescript
// packages/agents/custom/index.ts
import { MyCustomAgent } from './agent';
import { getOrchestrator } from '@devops/core';

const agent = new MyCustomAgent();
const orchestrator = await getOrchestrator();

// Register with orchestrator
orchestrator.registerAgent(agent);

// Start heartbeat
agent.startHeartbeat(orchestrator);
```

## Agent Lifecycle

### Initialization

1. Create agent instance with configuration
2. Connect to Orchestrator
3. Register capabilities
4. Start heartbeat loop

### Task Execution

1. Receive task from Orchestrator
2. Update status to `busy`
3. Execute task with timeout handling
4. Generate report with results
5. Submit report to Orchestrator
6. Update status to `idle`

### Shutdown

1. Complete current task (if any)
2. Stop heartbeat
3. Deregister from Orchestrator

## Best Practices

### Error Handling

```typescript
async executeTask(task: Task): Promise<Report> {
  try {
    // Wrap all operations in try-catch
    const result = await this.doWork(task.inputs);
    return this.successReport(task, result);
  } catch (error) {
    // Determine if error is recoverable
    const recoverable = this.isRecoverable(error);

    // Log for debugging
    this.logger.error({ taskId: task.id, error }, 'Task failed');

    // Return detailed error report
    return this.failureReport(task, error, recoverable);
  }
}

private isRecoverable(error: Error): boolean {
  const recoverableCodes = [
    'NETWORK_TIMEOUT',
    'RATE_LIMIT',
    'SERVICE_UNAVAILABLE'
  ];
  return recoverableCodes.includes(error.code);
}
```

### Timeout Handling

```typescript
async executeTask(task: Task): Promise<Report> {
  const timeout = task.inputs.timeoutMs ?? this.config.taskTimeoutMs;

  const result = await Promise.race([
    this.doWork(task.inputs),
    this.timeoutPromise(timeout)
  ]);

  return this.createReport(task, result);
}

private timeoutPromise(ms: number): Promise<never> {
  return new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error('Task execution timeout'));
    }, ms);
  });
}
```

### Heartbeat

```typescript
startHeartbeat(orchestrator: Orchestrator, intervalMs = 30000): void {
  this.heartbeatInterval = setInterval(async () => {
    try {
      await orchestrator.agentHeartbeat({
        agentId: this.id,
        status: this.status,
        currentTaskId: this.currentTaskId
      });
    } catch (error) {
      this.logger.warn({ error }, 'Heartbeat failed');
    }
  }, intervalMs);
}
```

### Metrics Collection

```typescript
async executeTask(task: Task): Promise<Report> {
  const metrics = {
    cpuPercent: 0,
    memoryMb: 0,
    networkBytes: 0
  };

  // Start metrics collection
  const metricsCollector = this.startMetrics();

  try {
    const result = await this.doWork(task.inputs);
    metrics = metricsCollector.collect();
    return this.successReport(task, result, metrics);
  } finally {
    metricsCollector.stop();
  }
}
```

## Testing Agents

### Unit Testing

```typescript
import { describe, it, expect, vi } from 'vitest';
import { MyCustomAgent } from './agent';

describe('MyCustomAgent', () => {
  it('should execute custom_task_1 successfully', async () => {
    const agent = new MyCustomAgent();

    const task = {
      id: 'test-task-1',
      workflowId: 'test-workflow-1',
      agent: 'custom',
      type: 'custom_task_1',
      status: 'pending',
      inputs: { param: 'value' }
    };

    const report = await agent.executeTask(task);

    expect(report.status).toBe('success');
    expect(report.outputs).toBeDefined();
  });

  it('should handle errors gracefully', async () => {
    const agent = new MyCustomAgent();

    const task = {
      id: 'test-task-2',
      workflowId: 'test-workflow-1',
      agent: 'custom',
      type: 'custom_task_1',
      status: 'pending',
      inputs: { shouldFail: true }
    };

    const report = await agent.executeTask(task);

    expect(report.status).toBe('failure');
    expect(report.errors.length).toBeGreaterThan(0);
  });
});
```

### Integration Testing

```typescript
import { describe, it, expect } from 'vitest';
import { MyCustomAgent } from './agent';
import { getOrchestrator } from '@devops/core';

describe('MyCustomAgent Integration', () => {
  it('should register and execute through orchestrator', async () => {
    const orchestrator = await getOrchestrator();
    const agent = new MyCustomAgent();

    orchestrator.registerAgent(agent);

    // Create workflow with custom task
    const workflow = orchestrator.createWorkflow({
      name: 'test-workflow',
      environment: 'sandbox',
      tasks: [{
        agent: 'custom',
        type: 'custom_task_1',
        inputs: { param: 'value' }
      }]
    });

    // Start and wait for completion
    await orchestrator.startWorkflow(workflow.id);

    // Verify task completed
    const tasks = orchestrator.getWorkflowTasks(workflow.id);
    expect(tasks[0].status).toBe('success');
  });
});
```

## Directory Structure

```
packages/agents/
├── base/                 # BaseAgent implementation
│   ├── agent.ts
│   └── types.ts
├── builder/             # Builder agent
│   ├── agent.ts
│   ├── docker.ts
│   └── index.ts
├── deployer/            # Deployer agent
│   ├── agent.ts
│   ├── kubernetes.ts
│   ├── terraform.ts
│   └── index.ts
├── validator/           # Validator agent
├── monitor/             # Monitor agent
├── auditor/             # Auditor agent
├── notifier/            # Notifier agent
└── custom/              # Your custom agents
    ├── agent.ts
    ├── __tests__/
    │   └── agent.test.ts
    └── index.ts
```

## Configuration

### Environment Variables

```bash
# Agent identification
AGENT_ID=builder-001
AGENT_TYPE=builder
AGENT_VERSION=1.0.0

# Orchestrator connection
ORCHESTRATOR_URL=http://localhost:3000/api

# Task execution
TASK_TIMEOUT_MS=300000
MAX_RETRIES=3

# Heartbeat
HEARTBEAT_INTERVAL_MS=30000
```

### Agent Configuration File

```json
{
  "agents": {
    "custom": {
      "enabled": true,
      "config": {
        "taskTimeoutMs": 300000,
        "maxConcurrency": 1,
        "retryPolicy": {
          "maxRetries": 3,
          "backoffMs": [1000, 2000, 4000],
          "retryableCodes": ["NETWORK_TIMEOUT", "RATE_LIMIT_429"]
        }
      }
    }
  }
}
```

## Security Considerations

1. **Input Validation**: Always validate task inputs before execution
2. **Secrets Handling**: Use the secrets manager, never log secrets
3. **Sandboxing**: Run untrusted code in isolated containers
4. **Resource Limits**: Set CPU/memory limits for task execution
5. **Network Security**: Use TLS for Orchestrator communication
