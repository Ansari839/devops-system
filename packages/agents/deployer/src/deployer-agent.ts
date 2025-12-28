/**
 * Deployer Agent
 *
 * T104: Agent responsible for Kubernetes and Terraform deployments.
 */

import type { AgentType } from '@devops/core';
import { BaseAgent, type TaskContext, type TaskResult, getLogger, createReport, type Report } from '@devops/core';
import {
  KubernetesClient,
  getKubernetesClient,
  type K8sManifest,
  type ApplyOptions,
  type ApplyResult,
  type RolloutStatus,
} from './kubernetes-client.js';
import {
  TerraformClient,
  createTerraformClient,
  type TerraformApplyOptions,
  type TerraformPlanSummary,
  type TerraformOutput,
} from './terraform-client.js';
import { RollbackManager, createRollbackManager, type RollbackReason } from './rollback-manager.js';
import { DeploymentMonitor, createDeploymentMonitor, type DeploymentHealth } from './deployment-monitor.js';

const logger = getLogger().child({ component: 'DeployerAgent' });

/** Deployer task types */
export type DeployerTaskType =
  | 'kubectl_apply'
  | 'kubectl_delete'
  | 'terraform_apply'
  | 'terraform_destroy'
  | 'rollback'
  | 'scale';

/** Kubernetes apply task inputs */
export interface KubectlApplyInputs {
  taskType: 'kubectl_apply';
  /** YAML manifests as strings */
  manifests: string[];
  /** Target namespace */
  namespace?: string;
  /** Dry run mode */
  dryRun?: boolean;
  /** Wait for rollout */
  wait?: boolean;
  /** Wait timeout in milliseconds */
  timeout?: number;
  /** Force replace */
  force?: boolean;
  /** Environment (for approval gates) */
  environment?: 'development' | 'staging' | 'production';
}

/** Kubernetes delete task inputs */
export interface KubectlDeleteInputs {
  taskType: 'kubectl_delete';
  /** Resource kind */
  kind: string;
  /** Resource name */
  name: string;
  /** Target namespace */
  namespace?: string;
  /** Wait for deletion */
  wait?: boolean;
  /** Grace period in seconds */
  gracePeriod?: number;
}

/** Terraform apply task inputs */
export interface TerraformApplyInputs {
  taskType: 'terraform_apply';
  /** Terraform working directory */
  workingDir: string;
  /** Variables file */
  varFile?: string;
  /** Inline variables */
  vars?: Record<string, string>;
  /** Target specific resources */
  target?: string[];
  /** Auto approve */
  autoApprove?: boolean;
  /** Use existing plan file */
  planFile?: string;
  /** Environment (for approval gates) */
  environment?: 'development' | 'staging' | 'production';
}

/** Terraform destroy task inputs */
export interface TerraformDestroyInputs {
  taskType: 'terraform_destroy';
  /** Terraform working directory */
  workingDir: string;
  /** Variables file */
  varFile?: string;
  /** Inline variables */
  vars?: Record<string, string>;
  /** Target specific resources */
  target?: string[];
  /** Auto approve */
  autoApprove?: boolean;
}

/** Rollback task inputs */
export interface RollbackInputs {
  taskType: 'rollback';
  /** Target type */
  targetType: 'kubernetes' | 'terraform';
  /** For kubernetes: deployment name */
  deploymentName?: string;
  /** For kubernetes: namespace */
  namespace?: string;
  /** For kubernetes: target revision */
  revision?: number;
  /** For terraform: working directory */
  workingDir?: string;
  /** Rollback reason */
  reason?: RollbackReason;
  /** Auto approve */
  autoApprove?: boolean;
}

/** Scale task inputs */
export interface ScaleInputs {
  taskType: 'scale';
  /** Deployment name */
  deploymentName: string;
  /** Namespace */
  namespace?: string;
  /** Target replicas */
  replicas: number;
}

/** Deploy outputs */
export interface DeployOutputs {
  environment?: string;
  namespace?: string;
  resources?: ApplyResult[];
  rolloutStatus?: RolloutStatus;
  revision?: number;
  previousRevision?: number;
  endpointUrl?: string;
  healthCheckPassed?: boolean;
  terraformOutputs?: Record<string, TerraformOutput>;
  planSummary?: TerraformPlanSummary;
  error?: string;
}

/**
 * DeployerAgent - Handles Kubernetes and Terraform deployments.
 */
export class DeployerAgent extends BaseAgent {
  readonly type: AgentType = 'deployer';

  private k8sClient: KubernetesClient;
  private terraformClients: Map<string, TerraformClient> = new Map();
  private rollbackManager: RollbackManager;
  private deploymentMonitor: DeploymentMonitor;

  constructor() {
    super({
      taskTimeoutMs: 600000, // 10 minutes for deployments
      maxConcurrency: 3,
    });

    this.k8sClient = getKubernetesClient();
    this.rollbackManager = createRollbackManager(this.k8sClient);
    this.deploymentMonitor = createDeploymentMonitor(this.k8sClient);
  }

  /**
   * Initialize the deployer agent.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Deployer Agent');

    // Connect to Kubernetes cluster
    const connected = await this.k8sClient.connect();
    if (!connected) {
      throw new Error('Failed to connect to Kubernetes cluster');
    }

    logger.info('Deployer Agent initialized');
  }

  /**
   * Stop the deployer agent.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Deployer Agent');

    // Stop all monitors
    this.deploymentMonitor.stopAll();

    // Disconnect from Kubernetes
    await this.k8sClient.disconnect();

    // Clear terraform clients
    for (const client of this.terraformClients.values()) {
      client.reset();
    }
    this.terraformClients.clear();

    logger.info('Deployer Agent stopped');
  }

  /**
   * Execute a deployer task.
   */
  protected async execute(context: TaskContext): Promise<TaskResult> {
    const taskType = context.inputs.taskType as DeployerTaskType;

    logger.debug({ taskId: context.taskId, taskType }, 'Executing deployer task');

    switch (taskType) {
      case 'kubectl_apply':
        return this.kubectlApply(context.taskId, context.inputs as unknown as KubectlApplyInputs);

      case 'kubectl_delete':
        return this.kubectlDelete(context.inputs as unknown as KubectlDeleteInputs);

      case 'terraform_apply':
        return this.terraformApply(context.taskId, context.inputs as unknown as TerraformApplyInputs);

      case 'terraform_destroy':
        return this.terraformDestroy(context.inputs as unknown as TerraformDestroyInputs);

      case 'rollback':
        return this.handleRollback(context.taskId, context.workflowId, context.inputs as unknown as RollbackInputs);

      case 'scale':
        return this.handleScale(context.inputs as unknown as ScaleInputs);

      default:
        // Try to infer from inputs
        if ('manifests' in context.inputs) {
          return this.kubectlApply(context.taskId, context.inputs as unknown as KubectlApplyInputs);
        }
        if ('workingDir' in context.inputs) {
          return this.terraformApply(context.taskId, context.inputs as unknown as TerraformApplyInputs);
        }

        return {
          status: 'failure',
          outputs: {
            error: `Unknown deployer task type: ${taskType}`,
          },
        };
    }
  }

  /**
   * Apply Kubernetes manifests.
   */
  private async kubectlApply(taskId: string, inputs: KubectlApplyInputs): Promise<TaskResult> {
    const {
      manifests,
      namespace = 'default',
      dryRun = false,
      wait = true,
      timeout = 300000,
      force = false,
      environment = 'development',
    } = inputs;

    logger.info({ taskId, namespace, manifestCount: manifests.length, dryRun }, 'Applying Kubernetes manifests');

    try {
      // Parse YAML manifests
      const parsedManifests = this.parseManifests(manifests);

      if (parsedManifests.length === 0) {
        return {
          status: 'failure',
          outputs: {
            error: 'No valid manifests provided',
          },
        };
      }

      // Apply options
      const applyOptions: ApplyOptions = {
        namespace,
        dryRun,
        force,
        wait,
        timeout,
      };

      // Apply manifests
      const result = await this.k8sClient.apply(parsedManifests, applyOptions);

      if (!result.success) {
        return {
          status: 'failure',
          outputs: {
            environment,
            namespace,
            resources: result.resources,
            error: result.error,
          },
          errors: [
            {
              code: 'APPLY_FAILED',
              message: result.error ?? 'Failed to apply manifests',
              recoverable: true,
            },
          ],
        };
      }

      // Get rollout status for deployments
      let rolloutStatus: RolloutStatus | undefined;
      let healthCheckPassed = true;

      const deployments = parsedManifests.filter(m => m.kind === 'Deployment');
      if (deployments.length > 0 && wait && !dryRun) {
        const deployment = deployments[0];
        const waitResult = await this.k8sClient.waitForRollout(
          deployment.metadata.name,
          namespace,
          timeout
        );

        if (!waitResult.success) {
          healthCheckPassed = false;
          logger.warn({ deployment: deployment.metadata.name }, 'Rollout wait failed');
        } else {
          rolloutStatus = waitResult.status;
        }
      }

      // Get revision info
      const revision = deployments.length > 0
        ? (await this.k8sClient.getDeploymentHistory(deployments[0].metadata.name, namespace)).length
        : undefined;

      logger.info(
        {
          taskId,
          resourceCount: result.resources.length,
          statuses: result.resources.map(r => r.status),
        },
        'Apply completed'
      );

      return {
        status: healthCheckPassed ? 'success' : 'partial',
        outputs: {
          environment,
          namespace,
          resources: result.resources,
          rolloutStatus,
          revision,
          healthCheckPassed,
        },
      };
    } catch (error) {
      logger.error({ taskId, error }, 'Apply execution error');
      return {
        status: 'failure',
        outputs: {
          environment,
          namespace,
          error: error instanceof Error ? error.message : 'Apply failed',
        },
        errors: [
          {
            code: 'APPLY_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Delete Kubernetes resources.
   */
  private async kubectlDelete(inputs: KubectlDeleteInputs): Promise<TaskResult> {
    const { kind, name, namespace = 'default', wait = true, gracePeriod } = inputs;

    logger.info({ kind, name, namespace }, 'Deleting Kubernetes resource');

    try {
      const result = await this.k8sClient.delete(kind, name, {
        namespace,
        wait,
        gracePeriod,
      });

      if (result.status === 'failed') {
        return {
          status: 'failure',
          outputs: {
            kind,
            name,
            namespace,
            error: result.message,
          },
          errors: [
            {
              code: 'DELETE_FAILED',
              message: result.message,
              recoverable: false,
            },
          ],
        };
      }

      return {
        status: 'success',
        outputs: {
          kind,
          name,
          namespace,
          deleted: true,
        },
      };
    } catch (error) {
      return {
        status: 'failure',
        outputs: {
          kind,
          name,
          namespace,
          error: error instanceof Error ? error.message : 'Delete failed',
        },
        errors: [
          {
            code: 'DELETE_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: false,
          },
        ],
      };
    }
  }

  /**
   * Apply Terraform configuration.
   */
  private async terraformApply(taskId: string, inputs: TerraformApplyInputs): Promise<TaskResult> {
    const {
      workingDir,
      varFile,
      vars,
      target,
      autoApprove = false,
      planFile,
      environment = 'development',
    } = inputs;

    logger.info({ taskId, workingDir, autoApprove }, 'Applying Terraform configuration');

    try {
      // Get or create terraform client
      let tfClient = this.terraformClients.get(workingDir);
      if (!tfClient) {
        tfClient = createTerraformClient(workingDir);
        this.terraformClients.set(workingDir, tfClient);
      }

      // Initialize if needed
      if (!tfClient.isInitialized()) {
        const initResult = await tfClient.init();
        if (!initResult.success) {
          return {
            status: 'failure',
            outputs: {
              environment,
              error: `Terraform init failed: ${initResult.error}`,
            },
            errors: [
              {
                code: 'TF_INIT_FAILED',
                message: initResult.error ?? 'Init failed',
                recoverable: true,
              },
            ],
          };
        }
      }

      // Run plan first if no plan file
      if (!planFile) {
        const planResult = await tfClient.plan({
          varFile,
          vars,
          target,
        });

        if (!planResult.success) {
          return {
            status: 'failure',
            outputs: {
              environment,
              error: `Terraform plan failed: ${planResult.error}`,
            },
            errors: [
              {
                code: 'TF_PLAN_FAILED',
                message: planResult.error ?? 'Plan failed',
                recoverable: true,
              },
            ],
          };
        }

        logger.info({ summary: planResult.summary }, 'Terraform plan complete');
      }

      // Apply
      const applyOptions: TerraformApplyOptions = {
        varFile,
        vars,
        target,
        autoApprove,
        planFile,
      };

      const applyResult = await tfClient.apply(applyOptions);

      if (!applyResult.success) {
        return {
          status: 'failure',
          outputs: {
            environment,
            planSummary: applyResult.summary,
            error: applyResult.error,
          },
          errors: [
            {
              code: 'TF_APPLY_FAILED',
              message: applyResult.error ?? 'Apply failed',
              recoverable: true,
            },
          ],
        };
      }

      logger.info(
        { taskId, summary: applyResult.summary },
        'Terraform apply completed'
      );

      return {
        status: 'success',
        outputs: {
          environment,
          planSummary: applyResult.summary,
          terraformOutputs: applyResult.outputs,
        },
      };
    } catch (error) {
      logger.error({ taskId, error }, 'Terraform apply error');
      return {
        status: 'failure',
        outputs: {
          environment,
          error: error instanceof Error ? error.message : 'Apply failed',
        },
        errors: [
          {
            code: 'TF_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Destroy Terraform resources.
   */
  private async terraformDestroy(inputs: TerraformDestroyInputs): Promise<TaskResult> {
    const { workingDir, varFile, vars, target, autoApprove = false } = inputs;

    logger.info({ workingDir, autoApprove }, 'Destroying Terraform resources');

    try {
      let tfClient = this.terraformClients.get(workingDir);
      if (!tfClient) {
        tfClient = createTerraformClient(workingDir);
        this.terraformClients.set(workingDir, tfClient);
      }

      if (!tfClient.isInitialized()) {
        const initResult = await tfClient.init();
        if (!initResult.success) {
          return {
            status: 'failure',
            outputs: {
              error: `Terraform init failed: ${initResult.error}`,
            },
          };
        }
      }

      const destroyResult = await tfClient.destroy({
        varFile,
        vars,
        target,
        autoApprove,
      });

      if (!destroyResult.success) {
        return {
          status: 'failure',
          outputs: {
            planSummary: destroyResult.summary,
            error: destroyResult.error,
          },
        };
      }

      return {
        status: 'success',
        outputs: {
          planSummary: destroyResult.summary,
          destroyed: true,
        },
      };
    } catch (error) {
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Destroy failed',
        },
      };
    }
  }

  /**
   * Handle rollback request.
   */
  private async handleRollback(
    taskId: string,
    workflowId: string,
    inputs: RollbackInputs
  ): Promise<TaskResult> {
    const {
      targetType,
      deploymentName,
      namespace = 'default',
      revision,
      workingDir,
      reason = 'manual_request',
      autoApprove = false,
    } = inputs;

    logger.info({ taskId, targetType, reason }, 'Processing rollback request');

    try {
      let config: unknown;

      if (targetType === 'kubernetes') {
        if (!deploymentName) {
          return {
            status: 'failure',
            outputs: { error: 'deploymentName required for kubernetes rollback' },
          };
        }
        config = { deploymentName, namespace, targetRevision: revision, wait: true };
      } else {
        if (!workingDir) {
          return {
            status: 'failure',
            outputs: { error: 'workingDir required for terraform rollback' },
          };
        }
        // Set terraform client on rollback manager
        let tfClient = this.terraformClients.get(workingDir);
        if (!tfClient) {
          tfClient = createTerraformClient(workingDir);
          this.terraformClients.set(workingDir, tfClient);
        }
        this.rollbackManager.setTerraformClient(tfClient);
        config = { workingDir, autoApprove };
      }

      const request = this.rollbackManager.createRollbackRequest(
        workflowId,
        taskId,
        targetType,
        reason,
        config as any,
        'deployer-agent'
      );

      const result = await this.rollbackManager.executeRollback(request);

      if (result.status === 'failed') {
        return {
          status: 'failure',
          outputs: {
            previousState: result.previousState,
            error: result.error,
          },
        };
      }

      return {
        status: 'success',
        outputs: {
          previousState: result.previousState,
          currentState: result.currentState,
          rolloutStatus: result.rolloutStatus,
        },
      };
    } catch (error) {
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Rollback failed',
        },
      };
    }
  }

  /**
   * Handle scale request.
   */
  private async handleScale(inputs: ScaleInputs): Promise<TaskResult> {
    const { deploymentName, namespace = 'default', replicas } = inputs;

    logger.info({ deploymentName, namespace, replicas }, 'Scaling deployment');

    try {
      const result = await this.k8sClient.scale(deploymentName, replicas, namespace);

      if (!result.success) {
        return {
          status: 'failure',
          outputs: {
            error: result.error,
          },
        };
      }

      return {
        status: 'success',
        outputs: {
          deploymentName,
          namespace,
          previousReplicas: result.previousReplicas,
          currentReplicas: result.currentReplicas,
        },
      };
    } catch (error) {
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Scale failed',
        },
      };
    }
  }

  /**
   * Parse YAML manifests.
   */
  private parseManifests(manifests: string[]): K8sManifest[] {
    const parsed: K8sManifest[] = [];

    for (const manifest of manifests) {
      try {
        // Simple YAML-like parsing for demo
        // In production, use a proper YAML parser
        const obj = JSON.parse(manifest);
        if (obj.apiVersion && obj.kind && obj.metadata) {
          parsed.push(obj as K8sManifest);
        }
      } catch {
        // Try to parse as simple object representation
        // In production, use js-yaml or similar
        logger.warn('Failed to parse manifest, skipping');
      }
    }

    return parsed;
  }

  /**
   * Get the Kubernetes client.
   */
  getKubernetesClient(): KubernetesClient {
    return this.k8sClient;
  }

  /**
   * Get the rollback manager.
   */
  getRollbackManager(): RollbackManager {
    return this.rollbackManager;
  }

  /**
   * Get the deployment monitor.
   */
  getDeploymentMonitor(): DeploymentMonitor {
    return this.deploymentMonitor;
  }

  /**
   * Generate deployment report.
   */
  generateReport(
    taskId: string,
    status: 'success' | 'failure' | 'partial',
    outputs: DeployOutputs,
    startedAt: string,
    durationMs: number
  ): Report {
    return createReport({
      taskId,
      agent: 'deployer',
      status,
      startedAt,
      completedAt: new Date().toISOString(),
      inputs: {},
      outputs,
      metrics: {},
    });
  }
}

// Singleton instance
let deployerInstance: DeployerAgent | null = null;

/**
 * Get the Deployer Agent instance.
 */
export function getDeployerAgent(): DeployerAgent {
  if (!deployerInstance) {
    deployerInstance = new DeployerAgent();
  }
  return deployerInstance;
}

/**
 * Create a new Deployer Agent (for testing).
 */
export function createDeployerAgent(): DeployerAgent {
  return new DeployerAgent();
}
