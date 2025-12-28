/**
 * State Manager
 *
 * Manages the persistent state stored in .devops/state.json
 * with atomic writes, locking, and validation.
 */

import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import type {
  State,
  Workflow,
  Task,
  Approval,
  Agent,
  ResourceLock,
} from '../types/index.js';
import { createInitialState, STATE_VERSION } from '../types/index.js';
import { atomicWrite, fileExists, ensureDir } from './atomic-write.js';
import { LockManager } from './lock-manager.js';
import { getSchemaLoader } from '../validation/index.js';

// Default state file path
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_STATE_PATH = join(__dirname, '../../../../.devops/state.json');

/** State update callback */
export type StateUpdateCallback = (state: State) => void;

/**
 * Manages the persistent state of the DevOps system.
 */
export class StateManager {
  private statePath: string;
  private state: State | null = null;
  private lockManager: LockManager;
  private updateCallbacks: Set<StateUpdateCallback> = new Set();
  private dirty: boolean = false;

  constructor(statePath: string = DEFAULT_STATE_PATH) {
    this.statePath = statePath;
    this.lockManager = new LockManager();
  }

  /**
   * Initialize the state manager.
   * Loads existing state or creates a new one.
   */
  async initialize(): Promise<void> {
    if (await fileExists(this.statePath)) {
      await this.load();
    } else {
      await ensureDir(this.statePath);
      this.state = createInitialState();
      await this.save();
    }
  }

  /**
   * Load state from disk.
   */
  async load(): Promise<State> {
    const content = await readFile(this.statePath, 'utf-8');
    const data = JSON.parse(content);

    // Validate against schema
    const loader = getSchemaLoader();
    try {
      const result = await loader.validate('state', data);
      if (!result.valid) {
        const errors = loader.formatErrors(result.errors);
        throw new Error(`Invalid state file:\n${errors}`);
      }
    } catch (error) {
      // Schema may not be loaded yet during initial setup
      if (error instanceof Error && !error.message.includes('Failed to load schema')) {
        throw error;
      }
    }

    this.state = data as State;
    this.lockManager.loadLocks(this.state.locks);
    this.dirty = false;
    return this.state;
  }

  /**
   * Save state to disk.
   */
  async save(): Promise<void> {
    if (!this.state) {
      throw new Error('State not initialized. Call initialize() first.');
    }

    // Update timestamp and locks
    this.state.lastUpdated = new Date().toISOString();
    this.state.locks = this.lockManager.getAllLocks();

    await atomicWrite(this.statePath, this.state);
    this.dirty = false;

    // Notify callbacks
    for (const callback of this.updateCallbacks) {
      try {
        callback(this.state);
      } catch {
        // Ignore callback errors
      }
    }
  }

  /**
   * Get the current state.
   */
  getState(): State {
    if (!this.state) {
      throw new Error('State not initialized. Call initialize() first.');
    }
    return this.state;
  }

  /**
   * Check if state has unsaved changes.
   */
  isDirty(): boolean {
    return this.dirty;
  }

  // ========== Workflow Operations ==========

  /**
   * Get a workflow by ID.
   */
  getWorkflow(id: string): Workflow | undefined {
    return this.getState().workflows[id];
  }

  /**
   * Get all workflows.
   */
  getAllWorkflows(): Workflow[] {
    return Object.values(this.getState().workflows);
  }

  /**
   * Add or update a workflow.
   */
  async setWorkflow(workflow: Workflow): Promise<void> {
    this.getState().workflows[workflow.id] = workflow;
    this.dirty = true;
    await this.save();
  }

  /**
   * Remove a workflow.
   */
  async removeWorkflow(id: string): Promise<boolean> {
    const state = this.getState();
    if (!state.workflows[id]) return false;

    delete state.workflows[id];
    this.dirty = true;
    await this.save();
    return true;
  }

  // ========== Task Operations ==========

  /**
   * Get a task by ID.
   */
  getTask(id: string): Task | undefined {
    return this.getState().tasks[id];
  }

  /**
   * Get all tasks for a workflow.
   */
  getWorkflowTasks(workflowId: string): Task[] {
    return Object.values(this.getState().tasks).filter((t) => t.workflowId === workflowId);
  }

  /**
   * Add or update a task.
   */
  async setTask(task: Task): Promise<void> {
    this.getState().tasks[task.id] = task;
    this.dirty = true;
    await this.save();
  }

  // ========== Approval Operations ==========

  /**
   * Get an approval by ID.
   */
  getApproval(id: string): Approval | undefined {
    return this.getState().approvals[id];
  }

  /**
   * Get pending approvals.
   */
  getPendingApprovals(): Approval[] {
    return Object.values(this.getState().approvals).filter((a) => a.status === 'pending');
  }

  /**
   * Add or update an approval.
   */
  async setApproval(approval: Approval): Promise<void> {
    this.getState().approvals[approval.id] = approval;
    this.dirty = true;
    await this.save();
  }

  // ========== Agent Operations ==========

  /**
   * Get an agent by ID.
   */
  getAgent(id: string): Agent | undefined {
    return this.getState().agents[id];
  }

  /**
   * Get all agents.
   */
  getAllAgents(): Agent[] {
    return Object.values(this.getState().agents);
  }

  /**
   * Add or update an agent.
   */
  async setAgent(agent: Agent): Promise<void> {
    this.getState().agents[agent.id] = agent;
    this.dirty = true;
    await this.save();
  }

  // ========== Lock Operations ==========

  /**
   * Acquire a lock on a resource.
   */
  acquireLock(
    resourceId: string,
    workflowId: string,
    durationMs?: number
  ): { acquired: boolean; error?: string } {
    const result = this.lockManager.acquire(resourceId, workflowId, durationMs);
    if (result.acquired) {
      this.dirty = true;
    }
    return { acquired: result.acquired, error: result.error };
  }

  /**
   * Release a lock on a resource.
   */
  releaseLock(resourceId: string, workflowId: string): boolean {
    const released = this.lockManager.release(resourceId, workflowId);
    if (released) {
      this.dirty = true;
    }
    return released;
  }

  /**
   * Check if a resource is locked.
   */
  isLocked(resourceId: string): boolean {
    return this.lockManager.isLocked(resourceId);
  }

  // ========== Callbacks ==========

  /**
   * Register a callback for state updates.
   */
  onUpdate(callback: StateUpdateCallback): () => void {
    this.updateCallbacks.add(callback);
    return () => this.updateCallbacks.delete(callback);
  }

  /**
   * Get the state version.
   */
  getVersion(): string {
    return this.getState().version;
  }

  /**
   * Check if state version matches expected.
   */
  checkVersion(): boolean {
    return this.getState().version === STATE_VERSION;
  }
}

// Singleton instance
let defaultStateManager: StateManager | null = null;

/**
 * Get the default state manager instance.
 */
export function getStateManager(statePath?: string): StateManager {
  if (!defaultStateManager || statePath) {
    defaultStateManager = new StateManager(statePath);
  }
  return defaultStateManager;
}
