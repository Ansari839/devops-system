/**
 * Integration Test: Audit Log Aggregation
 *
 * T080: Tests the complete audit trail aggregation flow.
 */

import { describe, it, expect, beforeEach, vi, afterEach } from 'vitest';

/** Simulated audit event types */
type AuditEventType =
  | 'workflow_created'
  | 'workflow_started'
  | 'workflow_paused'
  | 'workflow_resumed'
  | 'workflow_completed'
  | 'workflow_failed'
  | 'workflow_aborted'
  | 'task_started'
  | 'task_completed'
  | 'task_failed'
  | 'approval_requested'
  | 'approval_granted'
  | 'approval_rejected';

/** Audit Event */
interface AuditEvent {
  timestamp: string;
  type: AuditEventType;
  actor: string;
  details?: Record<string, unknown>;
}

/** Log Entry from various sources */
interface LogEntry {
  timestamp: string;
  level: 'info' | 'warn' | 'error';
  message: string;
  workflowId?: string;
  taskId?: string;
  agentType?: string;
  metadata?: Record<string, unknown>;
}

/** Simulated log sources */
interface LogSource {
  name: string;
  getLogs(workflowId: string): Promise<LogEntry[]>;
}

/**
 * Mock Log Aggregator for testing.
 */
class MockLogAggregator {
  private sources: LogSource[] = [];

  registerSource(source: LogSource): void {
    this.sources.push(source);
  }

  async aggregateLogs(workflowId: string): Promise<LogEntry[]> {
    const allLogs: LogEntry[] = [];

    for (const source of this.sources) {
      try {
        const logs = await source.getLogs(workflowId);
        allLogs.push(...logs);
      } catch (error) {
        console.warn(`Failed to fetch logs from source: ${source.name}`);
      }
    }

    // Sort by timestamp
    return allLogs.sort((a, b) =>
      new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );
  }
}

/**
 * Mock Workflow Tracer for testing.
 */
class MockWorkflowTracer {
  async traceWorkflow(logs: LogEntry[]): Promise<AuditEvent[]> {
    const events: AuditEvent[] = [];

    for (const log of logs) {
      const event = this.logToEvent(log);
      if (event) {
        events.push(event);
      }
    }

    return events;
  }

  private logToEvent(log: LogEntry): AuditEvent | null {
    // Map log messages to audit events
    const message = log.message.toLowerCase();

    if (message.includes('workflow created')) {
      return {
        timestamp: log.timestamp,
        type: 'workflow_created',
        actor: log.metadata?.initiatedBy as string ?? 'system',
        details: log.metadata,
      };
    }

    if (message.includes('workflow started')) {
      return {
        timestamp: log.timestamp,
        type: 'workflow_started',
        actor: log.agentType ?? 'orchestrator',
      };
    }

    if (message.includes('workflow completed')) {
      return {
        timestamp: log.timestamp,
        type: 'workflow_completed',
        actor: log.agentType ?? 'orchestrator',
        details: log.metadata,
      };
    }

    if (message.includes('workflow failed')) {
      return {
        timestamp: log.timestamp,
        type: 'workflow_failed',
        actor: log.agentType ?? 'orchestrator',
        details: log.metadata,
      };
    }

    if (message.includes('workflow paused')) {
      return {
        timestamp: log.timestamp,
        type: 'workflow_paused',
        actor: log.agentType ?? 'orchestrator',
        details: log.metadata,
      };
    }

    if (message.includes('workflow resumed')) {
      return {
        timestamp: log.timestamp,
        type: 'workflow_resumed',
        actor: log.metadata?.resumedBy as string ?? 'operator',
        details: log.metadata,
      };
    }

    if (message.includes('task started')) {
      return {
        timestamp: log.timestamp,
        type: 'task_started',
        actor: log.agentType ?? 'unknown',
        details: { taskId: log.taskId, ...log.metadata },
      };
    }

    if (message.includes('task completed')) {
      return {
        timestamp: log.timestamp,
        type: 'task_completed',
        actor: log.agentType ?? 'unknown',
        details: { taskId: log.taskId, ...log.metadata },
      };
    }

    if (message.includes('task failed')) {
      return {
        timestamp: log.timestamp,
        type: 'task_failed',
        actor: log.agentType ?? 'unknown',
        details: { taskId: log.taskId, ...log.metadata },
      };
    }

    if (message.includes('approval requested')) {
      return {
        timestamp: log.timestamp,
        type: 'approval_requested',
        actor: 'orchestrator',
        details: log.metadata,
      };
    }

    if (message.includes('approval granted') || message.includes('approved')) {
      return {
        timestamp: log.timestamp,
        type: 'approval_granted',
        actor: log.metadata?.approver as string ?? 'unknown',
        details: log.metadata,
      };
    }

    if (message.includes('approval rejected') || message.includes('rejected')) {
      return {
        timestamp: log.timestamp,
        type: 'approval_rejected',
        actor: log.metadata?.approver as string ?? 'unknown',
        details: log.metadata,
      };
    }

    return null;
  }
}

describe('Audit Log Aggregation Integration Tests (T080)', () => {
  let aggregator: MockLogAggregator;
  let tracer: MockWorkflowTracer;
  const workflowId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';

  beforeEach(() => {
    aggregator = new MockLogAggregator();
    tracer = new MockWorkflowTracer();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe('Log Aggregation', () => {
    it('should aggregate logs from multiple sources', async () => {
      // Register mock log sources
      const orchestratorLogs: LogSource = {
        name: 'orchestrator',
        getLogs: vi.fn().mockResolvedValue([
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            level: 'info',
            message: 'Workflow created',
            workflowId,
            metadata: { initiatedBy: 'user@example.com' },
          },
          {
            timestamp: '2025-12-25T10:01:00.000Z',
            level: 'info',
            message: 'Workflow started',
            workflowId,
            agentType: 'orchestrator',
          },
        ]),
      };

      const builderLogs: LogSource = {
        name: 'builder',
        getLogs: vi.fn().mockResolvedValue([
          {
            timestamp: '2025-12-25T10:02:00.000Z',
            level: 'info',
            message: 'Task started',
            workflowId,
            taskId: 'task-1',
            agentType: 'builder',
          },
          {
            timestamp: '2025-12-25T10:05:00.000Z',
            level: 'info',
            message: 'Task completed',
            workflowId,
            taskId: 'task-1',
            agentType: 'builder',
            metadata: { durationMs: 180000 },
          },
        ]),
      };

      aggregator.registerSource(orchestratorLogs);
      aggregator.registerSource(builderLogs);

      const logs = await aggregator.aggregateLogs(workflowId);

      expect(logs).toHaveLength(4);
      expect(logs[0].message).toBe('Workflow created');
      expect(logs[1].message).toBe('Workflow started');
      expect(logs[2].message).toBe('Task started');
      expect(logs[3].message).toBe('Task completed');
    });

    it('should sort logs by timestamp', async () => {
      const source1: LogSource = {
        name: 'source1',
        getLogs: vi.fn().mockResolvedValue([
          { timestamp: '2025-12-25T10:05:00.000Z', level: 'info', message: 'Event 3', workflowId },
          { timestamp: '2025-12-25T10:01:00.000Z', level: 'info', message: 'Event 1', workflowId },
        ]),
      };

      const source2: LogSource = {
        name: 'source2',
        getLogs: vi.fn().mockResolvedValue([
          { timestamp: '2025-12-25T10:03:00.000Z', level: 'info', message: 'Event 2', workflowId },
        ]),
      };

      aggregator.registerSource(source1);
      aggregator.registerSource(source2);

      const logs = await aggregator.aggregateLogs(workflowId);

      expect(logs[0].message).toBe('Event 1');
      expect(logs[1].message).toBe('Event 2');
      expect(logs[2].message).toBe('Event 3');
    });

    it('should handle source failures gracefully', async () => {
      const workingSource: LogSource = {
        name: 'working',
        getLogs: vi.fn().mockResolvedValue([
          { timestamp: '2025-12-25T10:00:00.000Z', level: 'info', message: 'Event', workflowId },
        ]),
      };

      const failingSource: LogSource = {
        name: 'failing',
        getLogs: vi.fn().mockRejectedValue(new Error('Connection failed')),
      };

      aggregator.registerSource(workingSource);
      aggregator.registerSource(failingSource);

      const logs = await aggregator.aggregateLogs(workflowId);

      expect(logs).toHaveLength(1);
      expect(logs[0].message).toBe('Event');
    });

    it('should return empty array when no logs found', async () => {
      const emptySource: LogSource = {
        name: 'empty',
        getLogs: vi.fn().mockResolvedValue([]),
      };

      aggregator.registerSource(emptySource);

      const logs = await aggregator.aggregateLogs(workflowId);

      expect(logs).toEqual([]);
    });
  });

  describe('Workflow Tracing', () => {
    it('should convert logs to audit events', async () => {
      const logs: LogEntry[] = [
        {
          timestamp: '2025-12-25T10:00:00.000Z',
          level: 'info',
          message: 'Workflow created',
          workflowId,
          metadata: { initiatedBy: 'admin@example.com' },
        },
        {
          timestamp: '2025-12-25T10:01:00.000Z',
          level: 'info',
          message: 'Workflow started',
          workflowId,
          agentType: 'orchestrator',
        },
        {
          timestamp: '2025-12-25T10:02:00.000Z',
          level: 'info',
          message: 'Task started',
          workflowId,
          taskId: 'task-1',
          agentType: 'builder',
        },
        {
          timestamp: '2025-12-25T10:05:00.000Z',
          level: 'info',
          message: 'Task completed',
          workflowId,
          taskId: 'task-1',
          agentType: 'builder',
        },
        {
          timestamp: '2025-12-25T10:10:00.000Z',
          level: 'info',
          message: 'Workflow completed',
          workflowId,
          agentType: 'orchestrator',
        },
      ];

      const events = await tracer.traceWorkflow(logs);

      expect(events).toHaveLength(5);
      expect(events[0].type).toBe('workflow_created');
      expect(events[0].actor).toBe('admin@example.com');
      expect(events[1].type).toBe('workflow_started');
      expect(events[2].type).toBe('task_started');
      expect(events[3].type).toBe('task_completed');
      expect(events[4].type).toBe('workflow_completed');
    });

    it('should handle approval flow', async () => {
      const logs: LogEntry[] = [
        {
          timestamp: '2025-12-25T10:00:00.000Z',
          level: 'info',
          message: 'Approval requested for production deploy',
          workflowId,
          metadata: { gateType: 'production_deploy' },
        },
        {
          timestamp: '2025-12-25T10:30:00.000Z',
          level: 'info',
          message: 'Approval granted',
          workflowId,
          metadata: { approver: 'approver@example.com', comments: 'Looks good' },
        },
      ];

      const events = await tracer.traceWorkflow(logs);

      expect(events).toHaveLength(2);
      expect(events[0].type).toBe('approval_requested');
      expect(events[1].type).toBe('approval_granted');
      expect(events[1].actor).toBe('approver@example.com');
    });

    it('should handle error flow', async () => {
      const logs: LogEntry[] = [
        {
          timestamp: '2025-12-25T10:00:00.000Z',
          level: 'info',
          message: 'Task started',
          workflowId,
          taskId: 'task-1',
          agentType: 'deployer',
        },
        {
          timestamp: '2025-12-25T10:01:00.000Z',
          level: 'error',
          message: 'Task failed',
          workflowId,
          taskId: 'task-1',
          agentType: 'deployer',
          metadata: { error: 'Connection timeout' },
        },
        {
          timestamp: '2025-12-25T10:01:01.000Z',
          level: 'error',
          message: 'Workflow paused due to error',
          workflowId,
          agentType: 'orchestrator',
        },
        {
          timestamp: '2025-12-25T10:30:00.000Z',
          level: 'info',
          message: 'Workflow resumed by operator',
          workflowId,
          agentType: 'orchestrator',
          metadata: { resumedBy: 'operator@example.com' },
        },
      ];

      const events = await tracer.traceWorkflow(logs);

      expect(events).toHaveLength(4);
      expect(events[0].type).toBe('task_started');
      expect(events[1].type).toBe('task_failed');
      expect(events[2].type).toBe('workflow_paused');
      expect(events[3].type).toBe('workflow_resumed');
      expect(events[3].actor).toBe('operator@example.com');
    });

    it('should skip unrecognized log entries', async () => {
      const logs: LogEntry[] = [
        {
          timestamp: '2025-12-25T10:00:00.000Z',
          level: 'debug',
          message: 'Some debug message',
          workflowId,
        },
        {
          timestamp: '2025-12-25T10:01:00.000Z',
          level: 'info',
          message: 'Workflow started',
          workflowId,
          agentType: 'orchestrator',
        },
      ];

      const events = await tracer.traceWorkflow(logs);

      expect(events).toHaveLength(1);
      expect(events[0].type).toBe('workflow_started');
    });
  });

  describe('End-to-End Aggregation', () => {
    it('should produce complete audit trail from multiple sources', async () => {
      // Simulate a complete workflow execution
      const orchestratorSource: LogSource = {
        name: 'orchestrator',
        getLogs: vi.fn().mockResolvedValue([
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            level: 'info',
            message: 'Workflow created',
            workflowId,
            metadata: { initiatedBy: 'user@example.com', name: 'deploy-prod' },
          },
          {
            timestamp: '2025-12-25T10:00:01.000Z',
            level: 'info',
            message: 'Workflow started',
            workflowId,
            agentType: 'orchestrator',
          },
          {
            timestamp: '2025-12-25T10:15:00.000Z',
            level: 'info',
            message: 'Approval requested for production_deploy',
            workflowId,
            metadata: { gateType: 'production_deploy' },
          },
          {
            timestamp: '2025-12-25T10:30:00.000Z',
            level: 'info',
            message: 'Workflow completed successfully',
            workflowId,
            agentType: 'orchestrator',
            metadata: { totalDurationMs: 1800000 },
          },
        ]),
      };

      const builderSource: LogSource = {
        name: 'builder',
        getLogs: vi.fn().mockResolvedValue([
          {
            timestamp: '2025-12-25T10:01:00.000Z',
            level: 'info',
            message: 'Task started: build_image',
            workflowId,
            taskId: 'build-task',
            agentType: 'builder',
          },
          {
            timestamp: '2025-12-25T10:05:00.000Z',
            level: 'info',
            message: 'Task completed: build_image',
            workflowId,
            taskId: 'build-task',
            agentType: 'builder',
            metadata: { imageTag: 'v1.2.3' },
          },
        ]),
      };

      const deployerSource: LogSource = {
        name: 'deployer',
        getLogs: vi.fn().mockResolvedValue([
          {
            timestamp: '2025-12-25T10:20:00.000Z',
            level: 'info',
            message: 'Approval granted for production deploy',
            workflowId,
            metadata: { approver: 'admin@example.com' },
          },
          {
            timestamp: '2025-12-25T10:21:00.000Z',
            level: 'info',
            message: 'Task started: kubectl_apply',
            workflowId,
            taskId: 'deploy-task',
            agentType: 'deployer',
          },
          {
            timestamp: '2025-12-25T10:25:00.000Z',
            level: 'info',
            message: 'Task completed: kubectl_apply',
            workflowId,
            taskId: 'deploy-task',
            agentType: 'deployer',
          },
        ]),
      };

      aggregator.registerSource(orchestratorSource);
      aggregator.registerSource(builderSource);
      aggregator.registerSource(deployerSource);

      const logs = await aggregator.aggregateLogs(workflowId);
      const events = await tracer.traceWorkflow(logs);

      // Verify complete audit trail
      expect(events.length).toBeGreaterThanOrEqual(8);

      // Verify chronological order
      for (let i = 1; i < events.length; i++) {
        const prevTime = new Date(events[i - 1].timestamp).getTime();
        const currTime = new Date(events[i].timestamp).getTime();
        expect(currTime).toBeGreaterThanOrEqual(prevTime);
      }

      // Verify key events are present
      const eventTypes = events.map(e => e.type);
      expect(eventTypes).toContain('workflow_created');
      expect(eventTypes).toContain('workflow_started');
      expect(eventTypes).toContain('task_started');
      expect(eventTypes).toContain('task_completed');
      expect(eventTypes).toContain('approval_requested');
      expect(eventTypes).toContain('approval_granted');
      expect(eventTypes).toContain('workflow_completed');
    });

    it('should reconstruct decision chain for failed workflow', async () => {
      const source: LogSource = {
        name: 'orchestrator',
        getLogs: vi.fn().mockResolvedValue([
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            level: 'info',
            message: 'Workflow created',
            workflowId,
            metadata: { initiatedBy: 'user@example.com' },
          },
          {
            timestamp: '2025-12-25T10:00:01.000Z',
            level: 'info',
            message: 'Workflow started',
            workflowId,
          },
          {
            timestamp: '2025-12-25T10:01:00.000Z',
            level: 'info',
            message: 'Task started',
            workflowId,
            taskId: 'task-1',
            agentType: 'builder',
          },
          {
            timestamp: '2025-12-25T10:02:00.000Z',
            level: 'error',
            message: 'Task failed',
            workflowId,
            taskId: 'task-1',
            agentType: 'builder',
            metadata: { error: 'Docker build failed' },
          },
          {
            timestamp: '2025-12-25T10:02:01.000Z',
            level: 'error',
            message: 'Workflow failed',
            workflowId,
            metadata: { error: 'Task task-1 failed', recoverable: false },
          },
        ]),
      };

      aggregator.registerSource(source);

      const logs = await aggregator.aggregateLogs(workflowId);
      const events = await tracer.traceWorkflow(logs);

      const eventTypes = events.map(e => e.type);
      expect(eventTypes).toContain('workflow_created');
      expect(eventTypes).toContain('workflow_started');
      expect(eventTypes).toContain('task_started');
      expect(eventTypes).toContain('task_failed');
      expect(eventTypes).toContain('workflow_failed');
    });
  });
});
