/**
 * Event Emitter for Agent-Orchestrator Messaging
 *
 * Provides pub/sub messaging between agents and orchestrator.
 */

import type {
  AgentEvent,
  EventType,
  EventHandler,
  TaskAssignedEvent,
  TaskStartedEvent,
  TaskProgressEvent,
  TaskCompletedEvent,
  TaskFailedEvent,
  ApprovalRequiredEvent,
  ApprovalDecidedEvent,
  WorkflowStateChangedEvent,
  AgentHeartbeatEvent,
} from './message-types.js';

/** Event handler map types */
type EventHandlerMap = {
  'task.assigned': EventHandler<TaskAssignedEvent>[];
  'task.started': EventHandler<TaskStartedEvent>[];
  'task.progress': EventHandler<TaskProgressEvent>[];
  'task.completed': EventHandler<TaskCompletedEvent>[];
  'task.failed': EventHandler<TaskFailedEvent>[];
  'approval.required': EventHandler<ApprovalRequiredEvent>[];
  'approval.decided': EventHandler<ApprovalDecidedEvent>[];
  'workflow.state_changed': EventHandler<WorkflowStateChangedEvent>[];
  'agent.heartbeat': EventHandler<AgentHeartbeatEvent>[];
  '*': EventHandler<AgentEvent>[]; // Wildcard for all events
};

/**
 * Event emitter for agent messaging.
 *
 * Implements hub-and-spoke pattern where all events
 * are routed through the Orchestrator.
 */
export class AgentEventEmitter {
  private handlers: EventHandlerMap = {
    'task.assigned': [],
    'task.started': [],
    'task.progress': [],
    'task.completed': [],
    'task.failed': [],
    'approval.required': [],
    'approval.decided': [],
    'workflow.state_changed': [],
    'agent.heartbeat': [],
    '*': [],
  };

  private eventHistory: AgentEvent[] = [];
  private maxHistorySize: number;

  constructor(maxHistorySize: number = 1000) {
    this.maxHistorySize = maxHistorySize;
  }

  /**
   * Subscribe to events of a specific type.
   */
  on<T extends EventType>(
    eventType: T,
    handler: EventHandler<Extract<AgentEvent, { type: T }>>
  ): () => void {
    const handlers = this.handlers[eventType] as EventHandler<AgentEvent>[];
    handlers.push(handler as EventHandler<AgentEvent>);

    // Return unsubscribe function
    return () => {
      const index = handlers.indexOf(handler as EventHandler<AgentEvent>);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    };
  }

  /**
   * Subscribe to all events.
   */
  onAll(handler: EventHandler<AgentEvent>): () => void {
    this.handlers['*'].push(handler);

    return () => {
      const index = this.handlers['*'].indexOf(handler);
      if (index > -1) {
        this.handlers['*'].splice(index, 1);
      }
    };
  }

  /**
   * Subscribe to an event once.
   */
  once<T extends EventType>(
    eventType: T,
    handler: EventHandler<Extract<AgentEvent, { type: T }>>
  ): () => void {
    const wrappedHandler: EventHandler<Extract<AgentEvent, { type: T }>> = (event) => {
      unsubscribe();
      return handler(event);
    };

    const unsubscribe = this.on(eventType, wrappedHandler);
    return unsubscribe;
  }

  /**
   * Emit an event to all subscribers.
   */
  async emit<T extends AgentEvent>(event: T): Promise<void> {
    // Add to history
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    // Get handlers for this event type
    const typeHandlers = this.handlers[event.type as EventType] as EventHandler<T>[];
    const wildcardHandlers = this.handlers['*'];

    // Call all handlers
    const allHandlers = [...typeHandlers, ...wildcardHandlers] as EventHandler<T>[];

    for (const handler of allHandlers) {
      try {
        await handler(event);
      } catch (error) {
        // Log error but don't stop other handlers
        console.error(`Error in event handler for ${event.type}:`, error);
      }
    }
  }

  /**
   * Emit an event synchronously.
   */
  emitSync<T extends AgentEvent>(event: T): void {
    // Add to history
    this.eventHistory.push(event);
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory.shift();
    }

    // Get handlers
    const typeHandlers = this.handlers[event.type as EventType] as EventHandler<T>[];
    const wildcardHandlers = this.handlers['*'];
    const allHandlers = [...typeHandlers, ...wildcardHandlers] as EventHandler<T>[];

    // Call handlers (ignoring promises)
    for (const handler of allHandlers) {
      try {
        handler(event);
      } catch (error) {
        console.error(`Error in event handler for ${event.type}:`, error);
      }
    }
  }

  /**
   * Wait for a specific event.
   */
  waitFor<T extends EventType>(
    eventType: T,
    timeoutMs: number = 30000,
    filter?: (event: Extract<AgentEvent, { type: T }>) => boolean
  ): Promise<Extract<AgentEvent, { type: T }>> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        unsubscribe();
        reject(new Error(`Timeout waiting for event: ${eventType}`));
      }, timeoutMs);

      const unsubscribe = this.on(eventType, ((event: Extract<AgentEvent, { type: T }>) => {
        if (!filter || filter(event)) {
          clearTimeout(timeout);
          unsubscribe();
          resolve(event);
        }
      }) as EventHandler<Extract<AgentEvent, { type: T }>>);
    });
  }

  /**
   * Get event history.
   */
  getHistory(filter?: { type?: EventType; correlationId?: string }): AgentEvent[] {
    let events = [...this.eventHistory];

    if (filter?.type) {
      events = events.filter((e) => e.type === filter.type);
    }

    if (filter?.correlationId) {
      events = events.filter((e) => e.correlationId === filter.correlationId);
    }

    return events;
  }

  /**
   * Clear event history.
   */
  clearHistory(): void {
    this.eventHistory = [];
  }

  /**
   * Remove all handlers.
   */
  removeAllListeners(): void {
    for (const key of Object.keys(this.handlers)) {
      this.handlers[key as keyof EventHandlerMap] = [];
    }
  }

  /**
   * Get handler count for an event type.
   */
  listenerCount(eventType: EventType | '*'): number {
    return this.handlers[eventType]?.length ?? 0;
  }
}

// Singleton instance for global event bus
let globalEmitter: AgentEventEmitter | null = null;

/**
 * Get the global event emitter instance.
 */
export function getEventEmitter(): AgentEventEmitter {
  if (!globalEmitter) {
    globalEmitter = new AgentEventEmitter();
  }
  return globalEmitter;
}
