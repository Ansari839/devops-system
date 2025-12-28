/**
 * Agent Registry
 *
 * Manages agent registration, discovery, and routing.
 */

import type { AgentType, TaskType } from '../types/task.js';
import type { Agent } from '../types/agent.js';
import { BaseAgent } from './base-agent.js';

/** Agent factory function type */
export type AgentFactory = () => BaseAgent | Promise<BaseAgent>;

/** Registered agent info */
interface RegisteredAgent {
  instance: BaseAgent;
  factory?: AgentFactory;
}

/**
 * Registry for agent discovery and routing.
 */
export class AgentRegistry {
  private agents: Map<string, RegisteredAgent> = new Map();
  private agentsByType: Map<AgentType, Set<string>> = new Map();

  /**
   * Register an agent instance.
   */
  register(agent: BaseAgent): void {
    const existing = this.agents.get(agent.id);
    if (existing) {
      throw new Error(`Agent with ID '${agent.id}' is already registered`);
    }

    this.agents.set(agent.id, { instance: agent });

    // Track by type
    if (!this.agentsByType.has(agent.type)) {
      this.agentsByType.set(agent.type, new Set());
    }
    this.agentsByType.get(agent.type)!.add(agent.id);
  }

  /**
   * Unregister an agent.
   */
  unregister(agentId: string): boolean {
    const registered = this.agents.get(agentId);
    if (!registered) return false;

    const agent = registered.instance;

    // Remove from type index
    const typeSet = this.agentsByType.get(agent.type);
    if (typeSet) {
      typeSet.delete(agentId);
      if (typeSet.size === 0) {
        this.agentsByType.delete(agent.type);
      }
    }

    this.agents.delete(agentId);
    return true;
  }

  /**
   * Get an agent by ID.
   */
  get(agentId: string): BaseAgent | undefined {
    return this.agents.get(agentId)?.instance;
  }

  /**
   * Get all agents of a specific type.
   */
  getByType(type: AgentType): BaseAgent[] {
    const ids = this.agentsByType.get(type);
    if (!ids) return [];

    return Array.from(ids)
      .map((id) => this.agents.get(id)?.instance)
      .filter((a): a is BaseAgent => a !== undefined);
  }

  /**
   * Get all registered agents.
   */
  getAll(): BaseAgent[] {
    return Array.from(this.agents.values()).map((r) => r.instance);
  }

  /**
   * Find agents that can handle a task type.
   */
  findByCapability(taskType: TaskType): BaseAgent[] {
    return this.getAll().filter((agent) => agent.canHandle(taskType));
  }

  /**
   * Find an available agent for a task type.
   * Returns the first idle agent that can handle the task.
   */
  findAvailable(taskType: TaskType): BaseAgent | undefined {
    const capable = this.findByCapability(taskType);
    return capable.find((agent) => agent.toAgent().status === 'idle');
  }

  /**
   * Get agent info as Agent objects.
   */
  getAgentInfo(): Agent[] {
    return this.getAll().map((a) => a.toAgent());
  }

  /**
   * Check if an agent type is registered.
   */
  hasType(type: AgentType): boolean {
    return this.agentsByType.has(type) && this.agentsByType.get(type)!.size > 0;
  }

  /**
   * Get count of registered agents.
   */
  get count(): number {
    return this.agents.size;
  }

  /**
   * Get count of agents by type.
   */
  countByType(type: AgentType): number {
    return this.agentsByType.get(type)?.size ?? 0;
  }

  /**
   * Initialize all registered agents.
   */
  async initializeAll(): Promise<void> {
    const agents = this.getAll();
    await Promise.all(agents.map((a) => a.initialize()));
  }

  /**
   * Stop all registered agents.
   */
  async stopAll(): Promise<void> {
    const agents = this.getAll();
    await Promise.all(agents.map((a) => a.stop()));
  }

  /**
   * Clear all registrations.
   */
  clear(): void {
    this.agents.clear();
    this.agentsByType.clear();
  }
}

// Singleton instance
let globalRegistry: AgentRegistry | null = null;

/**
 * Get the global agent registry.
 */
export function getAgentRegistry(): AgentRegistry {
  if (!globalRegistry) {
    globalRegistry = new AgentRegistry();
  }
  return globalRegistry;
}
