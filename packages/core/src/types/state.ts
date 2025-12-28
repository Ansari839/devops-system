/**
 * State type definitions for the DevOps orchestration system.
 * Based on data-model.md specifications.
 */

import type { Workflow } from './workflow.js';
import type { Task } from './task.js';
import type { Approval } from './approval.js';
import type { Agent } from './agent.js';

/** Resource lock to prevent concurrent modifications */
export interface ResourceLock {
  /** Resource identifier being locked */
  resourceId: string;

  /** Workflow ID holding the lock */
  heldBy: string;

  /** ISO 8601 timestamp when lock was acquired */
  acquiredAt: string;

  /** ISO 8601 timestamp when lock expires */
  expiresAt: string;
}

/**
 * The persistent record of all workflow and task statuses.
 */
export interface State {
  /** Schema version for migrations */
  version: string;

  /** ISO 8601 timestamp of last update */
  lastUpdated: string;

  /** Map of workflow ID to workflow object */
  workflows: Record<string, Workflow>;

  /** Map of task ID to task object */
  tasks: Record<string, Task>;

  /** Map of approval ID to approval object */
  approvals: Record<string, Approval>;

  /** Map of agent ID to agent object */
  agents: Record<string, Agent>;

  /** Resource locks to prevent concurrent modifications */
  locks: Record<string, ResourceLock>;
}

/** Current state schema version */
export const STATE_VERSION = '1.0.0';

/**
 * Creates an empty initial state.
 */
export function createInitialState(): State {
  return {
    version: STATE_VERSION,
    lastUpdated: new Date().toISOString(),
    workflows: {},
    tasks: {},
    approvals: {},
    agents: {},
    locks: {},
  };
}

/**
 * Check if a lock is expired.
 */
export function isLockExpired(lock: ResourceLock): boolean {
  return new Date(lock.expiresAt) < new Date();
}

/**
 * Create a new resource lock.
 */
export function createLock(
  resourceId: string,
  heldBy: string,
  durationMs: number = 30000
): ResourceLock {
  const now = new Date();
  return {
    resourceId,
    heldBy,
    acquiredAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + durationMs).toISOString(),
  };
}
