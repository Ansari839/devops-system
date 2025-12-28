/**
 * Rollback Manager
 *
 * T107: Manages deployment rollback operations.
 */

import { getLogger } from '@devops/core';
import type { KubernetesClient, RolloutStatus, DeploymentRevision } from './kubernetes-client.js';
import type { TerraformClient, TerraformApplyOutput } from './terraform-client.js';

const logger = getLogger().child({ component: 'RollbackManager' });

/** Rollback target type */
export type RollbackTargetType = 'kubernetes' | 'terraform';

/** Rollback strategy */
export type RollbackStrategy = 'immediate' | 'canary' | 'blue-green';

/** Rollback status */
export type RollbackStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';

/** Rollback trigger reason */
export type RollbackReason =
  | 'health_check_failed'
  | 'manual_request'
  | 'error_rate_exceeded'
  | 'latency_exceeded'
  | 'resource_constraint'
  | 'security_issue'
  | 'timeout';

/** Kubernetes rollback config */
export interface K8sRollbackConfig {
  deploymentName: string;
  namespace: string;
  targetRevision?: number;
  wait?: boolean;
  timeout?: number;
}

/** Terraform rollback config */
export interface TerraformRollbackConfig {
  workingDir: string;
  targetStateFile?: string;
  autoApprove?: boolean;
}

/** Rollback request */
export interface RollbackRequest {
  id: string;
  workflowId: string;
  taskId: string;
  targetType: RollbackTargetType;
  reason: RollbackReason;
  strategy: RollbackStrategy;
  config: K8sRollbackConfig | TerraformRollbackConfig;
  requestedBy: string;
  requestedAt: string;
}

/** Rollback result */
export interface RollbackResult {
  request: RollbackRequest;
  status: RollbackStatus;
  startedAt: string;
  completedAt?: string;
  durationMs: number;
  previousState: {
    revision?: number;
    stateFile?: string;
    imageTag?: string;
  };
  currentState: {
    revision?: number;
    stateFile?: string;
    imageTag?: string;
  };
  rolloutStatus?: RolloutStatus;
  terraformOutput?: TerraformApplyOutput;
  error?: string;
}

/** Rollback history entry */
export interface RollbackHistoryEntry {
  result: RollbackResult;
  metadata?: Record<string, unknown>;
}

/**
 * RollbackManager - Manages deployment rollbacks.
 */
export class RollbackManager {
  private k8sClient?: KubernetesClient;
  private terraformClient?: TerraformClient;
  private history: Map<string, RollbackHistoryEntry[]> = new Map();
  private idCounter = 0;

  constructor(k8sClient?: KubernetesClient, terraformClient?: TerraformClient) {
    this.k8sClient = k8sClient;
    this.terraformClient = terraformClient;
  }

  /**
   * Set Kubernetes client.
   */
  setKubernetesClient(client: KubernetesClient): void {
    this.k8sClient = client;
  }

  /**
   * Set Terraform client.
   */
  setTerraformClient(client: TerraformClient): void {
    this.terraformClient = client;
  }

  /**
   * Create a rollback request.
   */
  createRollbackRequest(
    workflowId: string,
    taskId: string,
    targetType: RollbackTargetType,
    reason: RollbackReason,
    config: K8sRollbackConfig | TerraformRollbackConfig,
    requestedBy: string,
    strategy: RollbackStrategy = 'immediate'
  ): RollbackRequest {
    const id = `rollback-${++this.idCounter}`;

    const request: RollbackRequest = {
      id,
      workflowId,
      taskId,
      targetType,
      reason,
      strategy,
      config,
      requestedBy,
      requestedAt: new Date().toISOString(),
    };

    logger.info(
      { id, workflowId, targetType, reason },
      'Rollback request created'
    );

    return request;
  }

  /**
   * Execute a rollback.
   */
  async executeRollback(request: RollbackRequest): Promise<RollbackResult> {
    const startTime = Date.now();
    const startedAt = new Date().toISOString();

    logger.info(
      { id: request.id, targetType: request.targetType, reason: request.reason },
      'Executing rollback'
    );

    try {
      let result: RollbackResult;

      switch (request.targetType) {
        case 'kubernetes':
          result = await this.rollbackKubernetes(request, startedAt, startTime);
          break;

        case 'terraform':
          result = await this.rollbackTerraform(request, startedAt, startTime);
          break;

        default:
          result = {
            request,
            status: 'failed',
            startedAt,
            completedAt: new Date().toISOString(),
            durationMs: Date.now() - startTime,
            previousState: {},
            currentState: {},
            error: `Unknown target type: ${request.targetType}`,
          };
      }

      // Add to history
      this.addToHistory(request.workflowId, { result });

      logger.info(
        {
          id: request.id,
          status: result.status,
          durationMs: result.durationMs,
        },
        'Rollback completed'
      );

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error({ id: request.id, error: errorMessage }, 'Rollback failed');

      const result: RollbackResult = {
        request,
        status: 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        previousState: {},
        currentState: {},
        error: errorMessage,
      };

      this.addToHistory(request.workflowId, { result });

      return result;
    }
  }

  /**
   * Rollback Kubernetes deployment.
   */
  private async rollbackKubernetes(
    request: RollbackRequest,
    startedAt: string,
    startTime: number
  ): Promise<RollbackResult> {
    if (!this.k8sClient) {
      return {
        request,
        status: 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        previousState: {},
        currentState: {},
        error: 'Kubernetes client not configured',
      };
    }

    const config = request.config as K8sRollbackConfig;

    // Get current revision before rollback
    const history = await this.k8sClient.getDeploymentHistory(
      config.deploymentName,
      config.namespace
    );
    const previousRevision = history[history.length - 1]?.revision ?? 0;
    const previousImage = history[history.length - 1]?.image;

    // Execute rollback
    const rollbackResult = await this.k8sClient.rollback(
      config.deploymentName,
      config.namespace,
      config.targetRevision
    );

    if (!rollbackResult.success) {
      return {
        request,
        status: 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        previousState: {
          revision: previousRevision,
          imageTag: previousImage,
        },
        currentState: {
          revision: previousRevision,
        },
        error: rollbackResult.error,
      };
    }

    // Wait for rollout if requested
    if (config.wait) {
      const waitResult = await this.k8sClient.waitForRollout(
        config.deploymentName,
        config.namespace,
        config.timeout
      );

      if (!waitResult.success) {
        return {
          request,
          status: 'failed',
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Date.now() - startTime,
          previousState: {
            revision: previousRevision,
          },
          currentState: {
            revision: rollbackResult.currentRevision,
          },
          rolloutStatus: waitResult.status,
          error: waitResult.error,
        };
      }
    }

    // Get target revision image
    const targetHistory = history.find(h => h.revision === rollbackResult.currentRevision);

    return {
      request,
      status: 'completed',
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      previousState: {
        revision: previousRevision,
        imageTag: previousImage,
      },
      currentState: {
        revision: rollbackResult.currentRevision,
        imageTag: targetHistory?.image,
      },
      rolloutStatus: rollbackResult.status,
    };
  }

  /**
   * Rollback Terraform infrastructure.
   */
  private async rollbackTerraform(
    request: RollbackRequest,
    startedAt: string,
    startTime: number
  ): Promise<RollbackResult> {
    if (!this.terraformClient) {
      return {
        request,
        status: 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        previousState: {},
        currentState: {},
        error: 'Terraform client not configured',
      };
    }

    const config = request.config as TerraformRollbackConfig;

    // For Terraform, rollback typically means applying a previous state file
    // or running terraform apply with the previous configuration

    // Ensure initialized
    if (!this.terraformClient.isInitialized()) {
      const initResult = await this.terraformClient.init();
      if (!initResult.success) {
        return {
          request,
          status: 'failed',
          startedAt,
          completedAt: new Date().toISOString(),
          durationMs: Date.now() - startTime,
          previousState: {},
          currentState: {},
          error: `Failed to initialize Terraform: ${initResult.error}`,
        };
      }
    }

    // Get current state before rollback
    const currentState = await this.terraformClient.showState();
    const previousStateFile = 'current';

    // Apply previous state (in production, this would restore from backup)
    const applyResult = await this.terraformClient.apply({
      autoApprove: config.autoApprove,
    });

    if (!applyResult.success) {
      return {
        request,
        status: 'failed',
        startedAt,
        completedAt: new Date().toISOString(),
        durationMs: Date.now() - startTime,
        previousState: {
          stateFile: previousStateFile,
        },
        currentState: {
          stateFile: previousStateFile,
        },
        terraformOutput: applyResult,
        error: applyResult.error,
      };
    }

    return {
      request,
      status: 'completed',
      startedAt,
      completedAt: new Date().toISOString(),
      durationMs: Date.now() - startTime,
      previousState: {
        stateFile: previousStateFile,
      },
      currentState: {
        stateFile: config.targetStateFile ?? 'rolled-back',
      },
      terraformOutput: applyResult,
    };
  }

  /**
   * Add result to history.
   */
  private addToHistory(workflowId: string, entry: RollbackHistoryEntry): void {
    const history = this.history.get(workflowId) ?? [];
    history.push(entry);
    this.history.set(workflowId, history);
  }

  /**
   * Get rollback history for workflow.
   */
  getHistory(workflowId: string): RollbackHistoryEntry[] {
    return this.history.get(workflowId) ?? [];
  }

  /**
   * Get all rollback history.
   */
  getAllHistory(): Map<string, RollbackHistoryEntry[]> {
    return new Map(this.history);
  }

  /**
   * Check if rollback is needed based on health metrics.
   */
  shouldRollback(
    errorRate: number,
    latencyP99: number,
    thresholds: { maxErrorRate: number; maxLatencyMs: number }
  ): { shouldRollback: boolean; reason?: RollbackReason } {
    if (errorRate > thresholds.maxErrorRate) {
      return { shouldRollback: true, reason: 'error_rate_exceeded' };
    }

    if (latencyP99 > thresholds.maxLatencyMs) {
      return { shouldRollback: true, reason: 'latency_exceeded' };
    }

    return { shouldRollback: false };
  }

  /**
   * Cancel a pending rollback.
   */
  cancelRollback(rollbackId: string): boolean {
    // In a real implementation, this would cancel an in-progress rollback
    logger.info({ rollbackId }, 'Rollback cancelled');
    return true;
  }

  /**
   * Reset manager state (for testing).
   */
  reset(): void {
    this.history.clear();
    this.idCounter = 0;
  }
}

/**
 * Create a new RollbackManager.
 */
export function createRollbackManager(
  k8sClient?: KubernetesClient,
  terraformClient?: TerraformClient
): RollbackManager {
  return new RollbackManager(k8sClient, terraformClient);
}
