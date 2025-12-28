/**
 * Agent infrastructure module exports.
 */

// Base agent
export {
  BaseAgent,
  type AgentLifecycleState,
  type TaskContext,
  type TaskResult,
} from './base-agent.js';

// Agent registry
export { AgentRegistry, getAgentRegistry, type AgentFactory } from './agent-registry.js';

// Event emitter
export { AgentEventEmitter, getEventEmitter } from './event-emitter.js';

// Message types
export {
  type BaseEvent,
  type EventType,
  type TaskAssignedEvent,
  type TaskStartedEvent,
  type TaskProgressEvent,
  type TaskCompletedEvent,
  type TaskFailedEvent,
  type ApprovalRequiredEvent,
  type ApprovalDecidedEvent,
  type WorkflowStateChangedEvent,
  type AgentHeartbeatEvent,
  type AgentEvent,
  type EventHandler,
  createEvent,
} from './message-types.js';
