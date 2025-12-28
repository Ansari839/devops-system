/**
 * Kubernetes Client
 *
 * T105: Client for Kubernetes operations (kubectl).
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'KubernetesClient' });

/** Resource kinds */
export type ResourceKind =
  | 'Deployment'
  | 'Service'
  | 'ConfigMap'
  | 'Secret'
  | 'Pod'
  | 'Ingress'
  | 'StatefulSet'
  | 'DaemonSet'
  | 'Job'
  | 'CronJob'
  | 'PersistentVolumeClaim'
  | 'HorizontalPodAutoscaler'
  | 'ServiceAccount'
  | 'Role'
  | 'RoleBinding'
  | 'ClusterRole'
  | 'ClusterRoleBinding'
  | 'Namespace';

/** Resource status after apply */
export type ResourceApplyStatus = 'created' | 'updated' | 'unchanged' | 'deleted' | 'failed';

/** Kubernetes resource metadata */
export interface ResourceMetadata {
  name: string;
  namespace?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
}

/** Kubernetes manifest */
export interface K8sManifest {
  apiVersion: string;
  kind: ResourceKind | string;
  metadata: ResourceMetadata;
  spec?: Record<string, unknown>;
  data?: Record<string, string>;
}

/** Apply result for a resource */
export interface ApplyResult {
  kind: string;
  name: string;
  namespace: string;
  status: ResourceApplyStatus;
  message: string;
}

/** Rollout status */
export interface RolloutStatus {
  replicas: number;
  readyReplicas: number;
  updatedReplicas: number;
  availableReplicas: number;
  conditions?: Array<{
    type: string;
    status: string;
    reason?: string;
    message?: string;
    lastUpdateTime?: string;
  }>;
}

/** Deployment history entry */
export interface DeploymentRevision {
  revision: number;
  createdAt: string;
  cause?: string;
  image?: string;
}

/** Apply options */
export interface ApplyOptions {
  namespace?: string;
  dryRun?: boolean;
  force?: boolean;
  serverSide?: boolean;
  fieldManager?: string;
  wait?: boolean;
  timeout?: number;
}

/** Apply output */
export interface ApplyOutput {
  success: boolean;
  resources: ApplyResult[];
  error?: string;
  durationMs: number;
}

/** Delete options */
export interface DeleteOptions {
  namespace?: string;
  wait?: boolean;
  timeout?: number;
  gracePeriod?: number;
}

/** Cluster info */
export interface ClusterInfo {
  name: string;
  serverUrl: string;
  version: {
    major: string;
    minor: string;
    gitVersion: string;
  };
  nodes: number;
  namespaces: string[];
}

/**
 * KubernetesClient - Client for Kubernetes operations.
 *
 * In production, this would use @kubernetes/client-node or kubectl.
 */
export class KubernetesClient {
  private connected = false;
  private kubeconfig: string | undefined;
  private context: string | undefined;
  private appliedResources: Map<string, K8sManifest> = new Map();
  private revisions: Map<string, DeploymentRevision[]> = new Map();

  constructor(kubeconfig?: string, context?: string) {
    this.kubeconfig = kubeconfig;
    this.context = context;
  }

  /**
   * Connect to cluster.
   */
  async connect(): Promise<boolean> {
    try {
      logger.info(
        { kubeconfig: this.kubeconfig, context: this.context },
        'Connecting to Kubernetes cluster'
      );

      // In production: Load kubeconfig and verify connectivity
      this.connected = true;
      logger.info('Connected to Kubernetes cluster');
      return true;
    } catch (error) {
      logger.error({ error }, 'Failed to connect to Kubernetes cluster');
      return false;
    }
  }

  /**
   * Check if connected.
   */
  isConnected(): boolean {
    return this.connected;
  }

  /**
   * Disconnect from cluster.
   */
  async disconnect(): Promise<void> {
    this.connected = false;
    logger.info('Disconnected from Kubernetes cluster');
  }

  /**
   * Get cluster info.
   */
  async getClusterInfo(): Promise<ClusterInfo | null> {
    if (!this.connected) {
      return null;
    }

    // In production: Use k8s API to get cluster info
    return {
      name: this.context ?? 'default',
      serverUrl: 'https://kubernetes.default.svc',
      version: {
        major: '1',
        minor: '28',
        gitVersion: 'v1.28.0',
      },
      nodes: 3,
      namespaces: ['default', 'kube-system', 'production', 'staging'],
    };
  }

  /**
   * Apply manifests to cluster.
   */
  async apply(manifests: K8sManifest[], options: ApplyOptions = {}): Promise<ApplyOutput> {
    const startTime = Date.now();

    if (!this.connected) {
      return {
        success: false,
        resources: [],
        error: 'Not connected to cluster',
        durationMs: Date.now() - startTime,
      };
    }

    logger.info(
      { resourceCount: manifests.length, namespace: options.namespace, dryRun: options.dryRun },
      'Applying manifests'
    );

    const results: ApplyResult[] = [];

    try {
      for (const manifest of manifests) {
        const namespace = options.namespace ?? manifest.metadata.namespace ?? 'default';
        const key = this.resourceKey(manifest.kind, manifest.metadata.name, namespace);

        let status: ResourceApplyStatus;
        let message: string;

        if (options.dryRun) {
          status = 'unchanged';
          message = `${manifest.kind.toLowerCase()}/${manifest.metadata.name} dry-run successful`;
        } else if (this.appliedResources.has(key)) {
          status = 'updated';
          message = `${manifest.kind.toLowerCase()}/${manifest.metadata.name} configured`;
          this.appliedResources.set(key, manifest);

          // Track revision for deployments
          if (manifest.kind === 'Deployment') {
            this.addRevision(key, manifest);
          }
        } else {
          status = 'created';
          message = `${manifest.kind.toLowerCase()}/${manifest.metadata.name} created`;
          this.appliedResources.set(key, manifest);

          // Track revision for deployments
          if (manifest.kind === 'Deployment') {
            this.addRevision(key, manifest);
          }
        }

        results.push({
          kind: manifest.kind,
          name: manifest.metadata.name,
          namespace,
          status,
          message,
        });
      }

      logger.info(
        { results: results.map(r => ({ kind: r.kind, name: r.name, status: r.status })) },
        'Manifests applied successfully'
      );

      return {
        success: true,
        resources: results,
        durationMs: Date.now() - startTime,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error({ error: errorMessage }, 'Failed to apply manifests');

      return {
        success: false,
        resources: results,
        error: errorMessage,
        durationMs: Date.now() - startTime,
      };
    }
  }

  /**
   * Delete resources from cluster.
   */
  async delete(
    kind: string,
    name: string,
    options: DeleteOptions = {}
  ): Promise<ApplyResult> {
    const namespace = options.namespace ?? 'default';
    const key = this.resourceKey(kind, name, namespace);

    logger.info({ kind, name, namespace }, 'Deleting resource');

    if (!this.connected) {
      return {
        kind,
        name,
        namespace,
        status: 'failed',
        message: 'Not connected to cluster',
      };
    }

    if (!this.appliedResources.has(key)) {
      return {
        kind,
        name,
        namespace,
        status: 'failed',
        message: `${kind.toLowerCase()}/${name} not found`,
      };
    }

    this.appliedResources.delete(key);

    return {
      kind,
      name,
      namespace,
      status: 'deleted',
      message: `${kind.toLowerCase()}/${name} deleted`,
    };
  }

  /**
   * Get rollout status for a deployment.
   */
  async getRolloutStatus(name: string, namespace = 'default'): Promise<RolloutStatus | null> {
    const key = this.resourceKey('Deployment', name, namespace);

    if (!this.connected || !this.appliedResources.has(key)) {
      return null;
    }

    // In production: Use k8s API to get rollout status
    return {
      replicas: 3,
      readyReplicas: 3,
      updatedReplicas: 3,
      availableReplicas: 3,
      conditions: [
        {
          type: 'Available',
          status: 'True',
          reason: 'MinimumReplicasAvailable',
          message: 'Deployment has minimum availability',
          lastUpdateTime: new Date().toISOString(),
        },
        {
          type: 'Progressing',
          status: 'True',
          reason: 'NewReplicaSetAvailable',
          message: 'ReplicaSet has successfully progressed',
          lastUpdateTime: new Date().toISOString(),
        },
      ],
    };
  }

  /**
   * Wait for rollout to complete.
   */
  async waitForRollout(
    name: string,
    namespace = 'default',
    timeoutMs = 300000
  ): Promise<{ success: boolean; status?: RolloutStatus; error?: string }> {
    const key = this.resourceKey('Deployment', name, namespace);

    if (!this.connected) {
      return { success: false, error: 'Not connected to cluster' };
    }

    if (!this.appliedResources.has(key)) {
      return { success: false, error: `Deployment ${name} not found in namespace ${namespace}` };
    }

    logger.info({ name, namespace, timeoutMs }, 'Waiting for rollout');

    // In production: Poll rollout status until ready or timeout
    const status = await this.getRolloutStatus(name, namespace);

    if (status && status.readyReplicas === status.replicas) {
      return { success: true, status };
    }

    return { success: false, status, error: 'Rollout did not complete in time' };
  }

  /**
   * Rollback a deployment.
   */
  async rollback(
    name: string,
    namespace = 'default',
    revision?: number
  ): Promise<{
    success: boolean;
    currentRevision: number;
    previousRevision: number;
    status?: RolloutStatus;
    error?: string;
  }> {
    const key = this.resourceKey('Deployment', name, namespace);

    if (!this.connected) {
      return {
        success: false,
        currentRevision: 0,
        previousRevision: 0,
        error: 'Not connected to cluster',
      };
    }

    if (!this.appliedResources.has(key)) {
      return {
        success: false,
        currentRevision: 0,
        previousRevision: 0,
        error: `Deployment ${name} not found in namespace ${namespace}`,
      };
    }

    const revisions = this.revisions.get(key) ?? [];
    if (revisions.length < 2) {
      return {
        success: false,
        currentRevision: revisions[0]?.revision ?? 0,
        previousRevision: 0,
        error: 'No previous revision to rollback to',
      };
    }

    const currentRevision = revisions[revisions.length - 1].revision;
    const targetRevision = revision ?? revisions[revisions.length - 2].revision;

    logger.info(
      { name, namespace, currentRevision, targetRevision },
      'Rolling back deployment'
    );

    // In production: Use kubectl rollout undo or k8s API
    const status = await this.getRolloutStatus(name, namespace);

    return {
      success: true,
      currentRevision: targetRevision,
      previousRevision: currentRevision,
      status,
    };
  }

  /**
   * Get deployment history.
   */
  async getDeploymentHistory(
    name: string,
    namespace = 'default'
  ): Promise<DeploymentRevision[]> {
    const key = this.resourceKey('Deployment', name, namespace);
    return this.revisions.get(key) ?? [];
  }

  /**
   * Scale a deployment.
   */
  async scale(
    name: string,
    replicas: number,
    namespace = 'default'
  ): Promise<{ success: boolean; previousReplicas: number; currentReplicas: number; error?: string }> {
    const key = this.resourceKey('Deployment', name, namespace);

    if (!this.connected) {
      return {
        success: false,
        previousReplicas: 0,
        currentReplicas: 0,
        error: 'Not connected to cluster',
      };
    }

    if (!this.appliedResources.has(key)) {
      return {
        success: false,
        previousReplicas: 0,
        currentReplicas: 0,
        error: `Deployment ${name} not found in namespace ${namespace}`,
      };
    }

    logger.info({ name, namespace, replicas }, 'Scaling deployment');

    // In production: Use k8s API to scale
    const previousReplicas = 3; // Mock previous

    return {
      success: true,
      previousReplicas,
      currentReplicas: replicas,
    };
  }

  /**
   * Get pod logs.
   */
  async getLogs(
    podName: string,
    namespace = 'default',
    options: { container?: string; tailLines?: number; since?: string } = {}
  ): Promise<string | null> {
    if (!this.connected) {
      return null;
    }

    logger.debug({ podName, namespace, options }, 'Getting pod logs');

    // In production: Use k8s API to get logs
    return `[2025-12-25T10:00:00Z] Application started\n[2025-12-25T10:00:01Z] Listening on port 8080`;
  }

  /**
   * Get resource by key.
   */
  getResource(kind: string, name: string, namespace = 'default'): K8sManifest | undefined {
    const key = this.resourceKey(kind, name, namespace);
    return this.appliedResources.get(key);
  }

  /**
   * List all applied resources.
   */
  listAppliedResources(): K8sManifest[] {
    return Array.from(this.appliedResources.values());
  }

  /**
   * Reset client state (for testing).
   */
  reset(): void {
    this.appliedResources.clear();
    this.revisions.clear();
  }

  /**
   * Generate resource key.
   */
  private resourceKey(kind: string, name: string, namespace: string): string {
    return `${kind}/${namespace}/${name}`;
  }

  /**
   * Add revision to history.
   */
  private addRevision(key: string, manifest: K8sManifest): void {
    const revisions = this.revisions.get(key) ?? [];
    const newRevision: DeploymentRevision = {
      revision: revisions.length + 1,
      createdAt: new Date().toISOString(),
      cause: 'kubectl apply',
      image: this.extractImage(manifest),
    };
    revisions.push(newRevision);
    this.revisions.set(key, revisions);
  }

  /**
   * Extract image from manifest.
   */
  private extractImage(manifest: K8sManifest): string | undefined {
    try {
      const spec = manifest.spec as Record<string, unknown>;
      const template = spec?.template as Record<string, unknown>;
      const templateSpec = template?.spec as Record<string, unknown>;
      const containers = templateSpec?.containers as Array<Record<string, unknown>>;
      return containers?.[0]?.image as string;
    } catch {
      return undefined;
    }
  }
}

// Singleton instance
let kubernetesClientInstance: KubernetesClient | null = null;

/**
 * Get KubernetesClient singleton.
 */
export function getKubernetesClient(): KubernetesClient {
  if (!kubernetesClientInstance) {
    kubernetesClientInstance = new KubernetesClient();
  }
  return kubernetesClientInstance;
}

/**
 * Create a new KubernetesClient (for testing).
 */
export function createKubernetesClient(kubeconfig?: string, context?: string): KubernetesClient {
  return new KubernetesClient(kubeconfig, context);
}
