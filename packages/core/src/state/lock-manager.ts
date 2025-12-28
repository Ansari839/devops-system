/**
 * Resource Lock Manager
 *
 * Implements file-based locking for preventing concurrent modifications
 * to the same resource.
 */

import type { ResourceLock } from '../types/index.js';
import { isLockExpired, createLock } from '../types/index.js';

/** Lock acquisition result */
export interface LockResult {
  acquired: boolean;
  lock: ResourceLock | null;
  error?: string;
}

/**
 * Manages resource locks for concurrent access control.
 */
export class LockManager {
  private locks: Map<string, ResourceLock> = new Map();
  private defaultDurationMs: number;

  constructor(defaultDurationMs: number = 30000) {
    this.defaultDurationMs = defaultDurationMs;
  }

  /**
   * Attempt to acquire a lock on a resource.
   */
  acquire(resourceId: string, workflowId: string, durationMs?: number): LockResult {
    const duration = durationMs ?? this.defaultDurationMs;

    // Check if lock already exists
    const existingLock = this.locks.get(resourceId);

    if (existingLock) {
      // Check if existing lock is expired
      if (isLockExpired(existingLock)) {
        // Remove expired lock and acquire new one
        this.locks.delete(resourceId);
      } else if (existingLock.heldBy === workflowId) {
        // Same workflow already holds the lock - extend it
        const newLock = createLock(resourceId, workflowId, duration);
        this.locks.set(resourceId, newLock);
        return { acquired: true, lock: newLock };
      } else {
        // Lock is held by another workflow
        return {
          acquired: false,
          lock: null,
          error: `Resource '${resourceId}' is locked by workflow '${existingLock.heldBy}'`,
        };
      }
    }

    // Acquire new lock
    const lock = createLock(resourceId, workflowId, duration);
    this.locks.set(resourceId, lock);
    return { acquired: true, lock };
  }

  /**
   * Release a lock on a resource.
   */
  release(resourceId: string, workflowId: string): boolean {
    const existingLock = this.locks.get(resourceId);

    if (!existingLock) {
      return false; // No lock exists
    }

    if (existingLock.heldBy !== workflowId) {
      return false; // Cannot release lock held by another workflow
    }

    this.locks.delete(resourceId);
    return true;
  }

  /**
   * Check if a resource is locked.
   */
  isLocked(resourceId: string): boolean {
    const lock = this.locks.get(resourceId);
    if (!lock) return false;

    // Remove expired locks during check
    if (isLockExpired(lock)) {
      this.locks.delete(resourceId);
      return false;
    }

    return true;
  }

  /**
   * Get the current lock holder for a resource.
   */
  getLockHolder(resourceId: string): string | null {
    const lock = this.locks.get(resourceId);
    if (!lock) return null;

    if (isLockExpired(lock)) {
      this.locks.delete(resourceId);
      return null;
    }

    return lock.heldBy;
  }

  /**
   * Get all current locks.
   */
  getAllLocks(): Record<string, ResourceLock> {
    // Clean up expired locks first
    this.cleanExpiredLocks();

    const result: Record<string, ResourceLock> = {};
    for (const [id, lock] of this.locks) {
      result[id] = lock;
    }
    return result;
  }

  /**
   * Load locks from state.
   */
  loadLocks(locks: Record<string, ResourceLock>): void {
    this.locks.clear();
    for (const [id, lock] of Object.entries(locks)) {
      if (!isLockExpired(lock)) {
        this.locks.set(id, lock);
      }
    }
  }

  /**
   * Remove all expired locks.
   */
  cleanExpiredLocks(): number {
    let removed = 0;
    for (const [id, lock] of this.locks) {
      if (isLockExpired(lock)) {
        this.locks.delete(id);
        removed++;
      }
    }
    return removed;
  }

  /**
   * Release all locks held by a workflow.
   */
  releaseAllForWorkflow(workflowId: string): number {
    let released = 0;
    for (const [id, lock] of this.locks) {
      if (lock.heldBy === workflowId) {
        this.locks.delete(id);
        released++;
      }
    }
    return released;
  }
}
