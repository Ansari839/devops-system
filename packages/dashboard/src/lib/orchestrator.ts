/**
 * Orchestrator Client
 *
 * Server-side singleton for accessing the Orchestrator Agent.
 */

import { getOrchestratorAgent } from '@devops/agent-orchestrator';
import type { OrchestratorAgent } from '@devops/agent-orchestrator';

let orchestrator: OrchestratorAgent | null = null;
let initialized = false;

/**
 * Get the initialized Orchestrator Agent.
 */
export async function getOrchestrator(): Promise<OrchestratorAgent> {
  if (!orchestrator) {
    orchestrator = getOrchestratorAgent();
  }

  if (!initialized) {
    await orchestrator.initialize();
    initialized = true;
  }

  return orchestrator;
}
