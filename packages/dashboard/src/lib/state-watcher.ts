/**
 * State Watcher
 *
 * T049: Watches for file changes in .devops/state.json and emits updates.
 */

import { watch, type FSWatcher } from 'fs';
import { readFile } from 'fs/promises';
import { resolve } from 'path';
import { EventEmitter } from 'events';
import type { State } from '@devops/core';

/** State change event */
export interface StateChangeEvent {
  type: 'state_changed';
  timestamp: string;
  state: State;
}

/** Workflow-specific change event */
export interface WorkflowChangeEvent {
  type: 'workflow_changed';
  timestamp: string;
  workflowId: string;
  previousStatus?: string;
  newStatus: string;
}

type StateEvent = StateChangeEvent | WorkflowChangeEvent;

/**
 * StateWatcher - watches the state file for changes and emits events.
 */
export class StateWatcher extends EventEmitter {
  private statePath: string;
  private watcher: FSWatcher | null = null;
  private lastState: State | null = null;
  private debounceTimeout: NodeJS.Timeout | null = null;
  private debounceMs: number;

  constructor(options: { statePath?: string; debounceMs?: number } = {}) {
    super();
    this.statePath = options.statePath ?? resolve(process.cwd(), '.devops/state.json');
    this.debounceMs = options.debounceMs ?? 100;
  }

  /**
   * Start watching the state file.
   */
  async start(): Promise<void> {
    // Load initial state
    await this.loadState();

    // Start watching
    this.watcher = watch(this.statePath, { persistent: false }, (eventType) => {
      if (eventType === 'change') {
        this.handleChange();
      }
    });

    this.watcher.on('error', (error) => {
      this.emit('error', error);
    });
  }

  /**
   * Stop watching.
   */
  stop(): void {
    if (this.watcher) {
      this.watcher.close();
      this.watcher = null;
    }
    if (this.debounceTimeout) {
      clearTimeout(this.debounceTimeout);
      this.debounceTimeout = null;
    }
  }

  /**
   * Get current state.
   */
  getState(): State | null {
    return this.lastState;
  }

  /**
   * Handle file change with debouncing.
   */
  private handleChange(): void {
    if (this.debounceTimeout) {
      clearTimeout(this.debounceTimeout);
    }

    this.debounceTimeout = setTimeout(async () => {
      await this.loadState();
    }, this.debounceMs);
  }

  /**
   * Load state from file and emit events.
   */
  private async loadState(): Promise<void> {
    try {
      const content = await readFile(this.statePath, 'utf-8');
      const newState = JSON.parse(content) as State;
      const timestamp = new Date().toISOString();

      // Detect workflow changes
      if (this.lastState) {
        this.detectWorkflowChanges(this.lastState, newState, timestamp);
      }

      // Emit state changed event
      const event: StateChangeEvent = {
        type: 'state_changed',
        timestamp,
        state: newState,
      };
      this.emit('change', event);

      this.lastState = newState;
    } catch (error) {
      // File might not exist yet, that's okay
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        this.emit('error', error);
      }
    }
  }

  /**
   * Detect changes in workflow statuses.
   */
  private detectWorkflowChanges(
    oldState: State,
    newState: State,
    timestamp: string
  ): void {
    // Check for workflow status changes
    for (const [workflowId, workflow] of Object.entries(newState.workflows)) {
      const oldWorkflow = oldState.workflows[workflowId];

      if (!oldWorkflow || oldWorkflow.status !== workflow.status) {
        const event: WorkflowChangeEvent = {
          type: 'workflow_changed',
          timestamp,
          workflowId,
          previousStatus: oldWorkflow?.status,
          newStatus: workflow.status,
        };
        this.emit('workflow', event);
      }
    }
  }
}

// Singleton instance
let watcherInstance: StateWatcher | null = null;

/**
 * Get the StateWatcher singleton.
 */
export function getStateWatcher(): StateWatcher {
  if (!watcherInstance) {
    watcherInstance = new StateWatcher();
  }
  return watcherInstance;
}
