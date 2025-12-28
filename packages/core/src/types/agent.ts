/**
 * Agent type definitions for the DevOps orchestration system.
 * Based on data-model.md specifications.
 */

import type { AgentType, TaskType } from './task.js';

/** Agent operational status */
export type AgentStatus =
  | 'idle' // Ready to accept tasks
  | 'busy' // Executing a task
  | 'offline' // Not responding to heartbeats
  | 'error'; // In error state

/** Retry policy for transient errors */
export interface RetryPolicy {
  /** Maximum retry attempts */
  maxRetries: number;

  /** Backoff delays in milliseconds */
  backoffMs: number[];

  /** Error codes eligible for retry */
  retryableCodes: string[];
}

/** Agent configuration options */
export interface AgentConfig {
  /** Timeout for task execution in milliseconds */
  taskTimeoutMs: number;

  /** Maximum concurrent tasks (usually 1) */
  maxConcurrency: number;

  /** Retry policy for transient errors */
  retryPolicy: RetryPolicy;
}

/**
 * A specialized component responsible for a single DevOps domain.
 */
export interface Agent {
  /** Unique agent instance identifier */
  id: string;

  /** Agent type/role */
  type: AgentType;

  /** Current agent status */
  status: AgentStatus;

  /** List of capabilities this agent provides */
  capabilities: TaskType[];

  /** Agent version */
  version: string;

  /** ISO 8601 timestamp of last heartbeat */
  lastHeartbeat: string;

  /** Current task being executed (null if idle) */
  currentTaskId: string | null;

  /** Agent configuration */
  config: AgentConfig;
}

/** Default retry policy for agents */
export const DEFAULT_RETRY_POLICY: RetryPolicy = {
  maxRetries: 3,
  backoffMs: [1000, 2000, 4000],
  retryableCodes: ['NETWORK_TIMEOUT', 'RATE_LIMIT_429', 'SERVICE_UNAVAILABLE_503'],
};

/** Default agent configuration */
export const DEFAULT_AGENT_CONFIG: AgentConfig = {
  taskTimeoutMs: 300000, // 5 minutes
  maxConcurrency: 1,
  retryPolicy: DEFAULT_RETRY_POLICY,
};

/** Agent capabilities by type */
export const AGENT_CAPABILITIES: Record<AgentType, TaskType[]> = {
  orchestrator: [],
  builder: ['build_image', 'push_image', 'tag_image'],
  deployer: ['terraform_plan', 'terraform_apply', 'kubectl_apply', 'rollback'],
  validator: ['validate_report', 'validate_state', 'validate_contract'],
  monitor: ['configure_scrape', 'check_health', 'collect_metrics', 'check_alerts'],
  auditor: ['aggregate_logs', 'generate_report', 'trace_workflow'],
  notifier: ['send_approval_request', 'send_alert', 'send_completion'],
};

/** Core agents that are always required */
export const CORE_AGENTS: AgentType[] = ['orchestrator', 'validator', 'auditor'];

/** Optional agents that can be included per workflow */
export const OPTIONAL_AGENTS: AgentType[] = ['builder', 'deployer', 'monitor', 'notifier'];
