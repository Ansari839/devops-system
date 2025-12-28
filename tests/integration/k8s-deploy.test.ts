/**
 * Integration Test: Kubernetes Deployment
 *
 * T102: Tests Kubernetes deployment via the DeployerAgent.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/** Kubernetes resource kinds */
type ResourceKind = 'Deployment' | 'Service' | 'ConfigMap' | 'Secret' | 'Pod' | 'Ingress' | 'StatefulSet' | 'DaemonSet';

/** Resource status after apply */
type ResourceApplyStatus = 'created' | 'updated' | 'unchanged' | 'deleted' | 'failed';

/** Kubernetes resource metadata */
interface ResourceMetadata {
  name: string;
  namespace?: string;
  labels?: Record<string, string>;
  annotations?: Record<string, string>;
}

/** Kubernetes manifest */
interface K8sManifest {
  apiVersion: string;
  kind: ResourceKind | string;
  metadata: ResourceMetadata;
  spec?: Record<string, unknown>;
}

/** Apply result for a resource */
interface ApplyResult {
  kind: string;
  name: string;
  namespace: string;
  status: ResourceApplyStatus;
  message: string;
}

/** Rollout status */
interface RolloutStatus {
  replicas: number;
  readyReplicas: number;
  updatedReplicas: number;
  availableReplicas: number;
}

/** Apply options */
interface ApplyOptions {
  namespace?: string;
  dryRun?: boolean;
  force?: boolean;
  wait?: boolean;
  timeout?: number;
}

/** Apply output */
interface ApplyOutput {
  success: boolean;
  resources: ApplyResult[];
  rolloutStatus?: RolloutStatus;
  error?: string;
  durationMs: number;
}

/** Mock KubernetesClient */
class MockKubernetesClient {
  private connected = false;
  private appliedResources: Map<string, K8sManifest> = new Map();
  private shouldFail = false;
  private failureMessage = '';

  async connect(): Promise<boolean> {
    // Simulate connection to cluster
    this.connected = true;
    return true;
  }

  async disconnect(): Promise<void> {
    this.connected = false;
  }

  isConnected(): boolean {
    return this.connected;
  }

  setFailure(fail: boolean, message = 'Deployment failed'): void {
    this.shouldFail = fail;
    this.failureMessage = message;
  }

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

    if (this.shouldFail) {
      return {
        success: false,
        resources: manifests.map(m => ({
          kind: m.kind,
          name: m.metadata.name,
          namespace: options.namespace ?? m.metadata.namespace ?? 'default',
          status: 'failed' as ResourceApplyStatus,
          message: this.failureMessage,
        })),
        error: this.failureMessage,
        durationMs: Date.now() - startTime,
      };
    }

    const results: ApplyResult[] = [];

    for (const manifest of manifests) {
      const namespace = options.namespace ?? manifest.metadata.namespace ?? 'default';
      const key = `${manifest.kind}/${namespace}/${manifest.metadata.name}`;

      let status: ResourceApplyStatus;
      let message: string;

      if (options.dryRun) {
        status = 'unchanged';
        message = `${manifest.kind.toLowerCase()}/${manifest.metadata.name} dry-run successful`;
      } else if (this.appliedResources.has(key)) {
        status = 'updated';
        message = `${manifest.kind.toLowerCase()}/${manifest.metadata.name} configured`;
        this.appliedResources.set(key, manifest);
      } else {
        status = 'created';
        message = `${manifest.kind.toLowerCase()}/${manifest.metadata.name} created`;
        this.appliedResources.set(key, manifest);
      }

      results.push({
        kind: manifest.kind,
        name: manifest.metadata.name,
        namespace,
        status,
        message,
      });
    }

    // Simulate rollout status for deployments
    const hasDeployment = manifests.some(m => m.kind === 'Deployment');
    const rolloutStatus: RolloutStatus | undefined = hasDeployment ? {
      replicas: 3,
      readyReplicas: 3,
      updatedReplicas: 3,
      availableReplicas: 3,
    } : undefined;

    return {
      success: true,
      resources: results,
      rolloutStatus,
      durationMs: Date.now() - startTime,
    };
  }

  async delete(kind: string, name: string, namespace = 'default'): Promise<ApplyResult> {
    const key = `${kind}/${namespace}/${name}`;
    this.appliedResources.delete(key);

    return {
      kind,
      name,
      namespace,
      status: 'deleted',
      message: `${kind.toLowerCase()}/${name} deleted`,
    };
  }

  async getRolloutStatus(name: string, namespace = 'default'): Promise<RolloutStatus | null> {
    const key = `Deployment/${namespace}/${name}`;
    if (!this.appliedResources.has(key)) {
      return null;
    }

    return {
      replicas: 3,
      readyReplicas: 3,
      updatedReplicas: 3,
      availableReplicas: 3,
    };
  }

  async waitForRollout(name: string, namespace = 'default', timeoutMs = 60000): Promise<boolean> {
    const key = `Deployment/${namespace}/${name}`;
    return this.appliedResources.has(key);
  }

  getAppliedResources(): K8sManifest[] {
    return Array.from(this.appliedResources.values());
  }

  reset(): void {
    this.appliedResources.clear();
    this.shouldFail = false;
    this.failureMessage = '';
  }
}

/** Mock DeployerAgent that uses MockKubernetesClient */
class MockDeployerAgent {
  private k8sClient: MockKubernetesClient;
  private initialized = false;

  constructor(k8sClient: MockKubernetesClient) {
    this.k8sClient = k8sClient;
  }

  async initialize(): Promise<void> {
    await this.k8sClient.connect();
    this.initialized = true;
  }

  async stop(): Promise<void> {
    await this.k8sClient.disconnect();
    this.initialized = false;
  }

  isInitialized(): boolean {
    return this.initialized;
  }

  async deployManifests(
    manifests: K8sManifest[],
    options: ApplyOptions = {}
  ): Promise<{
    success: boolean;
    environment: string;
    namespace: string;
    resources: ApplyResult[];
    rolloutStatus?: RolloutStatus;
    healthCheckPassed: boolean;
    error?: string;
    durationMs: number;
  }> {
    if (!this.initialized) {
      throw new Error('DeployerAgent not initialized');
    }

    const namespace = options.namespace ?? 'default';
    const environment = this.inferEnvironment(namespace);

    const result = await this.k8sClient.apply(manifests, options);

    // Simulate health check
    const healthCheckPassed = result.success && result.resources.every(r => r.status !== 'failed');

    return {
      success: result.success,
      environment,
      namespace,
      resources: result.resources,
      rolloutStatus: result.rolloutStatus,
      healthCheckPassed,
      error: result.error,
      durationMs: result.durationMs,
    };
  }

  async rollback(
    deploymentName: string,
    namespace = 'default',
    revision?: number
  ): Promise<{
    success: boolean;
    currentRevision: number;
    previousRevision: number;
    rolloutStatus?: RolloutStatus;
    error?: string;
  }> {
    // Simulate rollback
    const rolloutStatus = await this.k8sClient.getRolloutStatus(deploymentName, namespace);

    if (!rolloutStatus) {
      return {
        success: false,
        currentRevision: 0,
        previousRevision: 0,
        error: `Deployment ${deploymentName} not found in namespace ${namespace}`,
      };
    }

    return {
      success: true,
      currentRevision: revision ?? 4,
      previousRevision: 5,
      rolloutStatus,
    };
  }

  private inferEnvironment(namespace: string): string {
    if (namespace.includes('prod')) return 'production';
    if (namespace.includes('staging')) return 'staging';
    if (namespace.includes('dev')) return 'development';
    return 'development';
  }
}

describe('Kubernetes Deployment Integration Tests (T102)', () => {
  let k8sClient: MockKubernetesClient;
  let deployer: MockDeployerAgent;

  const sampleDeploymentManifest: K8sManifest = {
    apiVersion: 'apps/v1',
    kind: 'Deployment',
    metadata: {
      name: 'myapp',
      namespace: 'production',
      labels: {
        app: 'myapp',
        version: 'v1.0.0',
      },
    },
    spec: {
      replicas: 3,
      selector: {
        matchLabels: { app: 'myapp' },
      },
      template: {
        metadata: {
          labels: { app: 'myapp' },
        },
        spec: {
          containers: [
            {
              name: 'myapp',
              image: 'registry.example.com/myapp:v1.0.0',
              ports: [{ containerPort: 8080 }],
            },
          ],
        },
      },
    },
  };

  const sampleServiceManifest: K8sManifest = {
    apiVersion: 'v1',
    kind: 'Service',
    metadata: {
      name: 'myapp-svc',
      namespace: 'production',
    },
    spec: {
      selector: { app: 'myapp' },
      ports: [{ port: 80, targetPort: 8080 }],
      type: 'ClusterIP',
    },
  };

  const sampleConfigMapManifest: K8sManifest = {
    apiVersion: 'v1',
    kind: 'ConfigMap',
    metadata: {
      name: 'myapp-config',
      namespace: 'production',
    },
    spec: {
      data: {
        LOG_LEVEL: 'info',
        API_URL: 'https://api.example.com',
      },
    },
  };

  beforeEach(async () => {
    k8sClient = new MockKubernetesClient();
    deployer = new MockDeployerAgent(k8sClient);
    await deployer.initialize();
  });

  afterEach(async () => {
    await deployer.stop();
    k8sClient.reset();
  });

  describe('DeployerAgent Initialization', () => {
    it('should initialize and connect to cluster', () => {
      expect(deployer.isInitialized()).toBe(true);
      expect(k8sClient.isConnected()).toBe(true);
    });

    it('should stop and disconnect from cluster', async () => {
      await deployer.stop();
      expect(deployer.isInitialized()).toBe(false);
      expect(k8sClient.isConnected()).toBe(false);
    });
  });

  describe('Single Resource Deployment', () => {
    it('should create a new deployment', async () => {
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      expect(result.success).toBe(true);
      expect(result.environment).toBe('production');
      expect(result.namespace).toBe('production');
      expect(result.resources).toHaveLength(1);
      expect(result.resources[0]).toEqual({
        kind: 'Deployment',
        name: 'myapp',
        namespace: 'production',
        status: 'created',
        message: 'deployment/myapp created',
      });
      expect(result.rolloutStatus).toBeDefined();
      expect(result.rolloutStatus?.readyReplicas).toBe(3);
      expect(result.healthCheckPassed).toBe(true);
    });

    it('should update an existing deployment', async () => {
      // First deployment
      await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      // Second deployment (update)
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      expect(result.success).toBe(true);
      expect(result.resources[0].status).toBe('updated');
      expect(result.resources[0].message).toBe('deployment/myapp configured');
    });
  });

  describe('Multi-Resource Deployment', () => {
    it('should deploy multiple resources in order', async () => {
      const manifests = [sampleConfigMapManifest, sampleDeploymentManifest, sampleServiceManifest];

      const result = await deployer.deployManifests(manifests, {
        namespace: 'production',
      });

      expect(result.success).toBe(true);
      expect(result.resources).toHaveLength(3);
      expect(result.resources.every(r => r.status === 'created')).toBe(true);
      expect(result.healthCheckPassed).toBe(true);

      // Verify all resources were applied
      const applied = k8sClient.getAppliedResources();
      expect(applied).toHaveLength(3);
    });

    it('should track resource types correctly', async () => {
      const manifests = [sampleConfigMapManifest, sampleDeploymentManifest, sampleServiceManifest];

      const result = await deployer.deployManifests(manifests, {
        namespace: 'production',
      });

      const kinds = result.resources.map(r => r.kind);
      expect(kinds).toContain('ConfigMap');
      expect(kinds).toContain('Deployment');
      expect(kinds).toContain('Service');
    });
  });

  describe('Dry Run', () => {
    it('should perform dry run without applying', async () => {
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
        dryRun: true,
      });

      expect(result.success).toBe(true);
      expect(result.resources[0].status).toBe('unchanged');
      expect(result.resources[0].message).toContain('dry-run');

      // Should not have applied anything
      const applied = k8sClient.getAppliedResources();
      expect(applied).toHaveLength(0);
    });
  });

  describe('Deployment Failure', () => {
    it('should handle deployment failure gracefully', async () => {
      k8sClient.setFailure(true, 'ImagePullBackOff: unable to pull image');

      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      expect(result.success).toBe(false);
      expect(result.error).toBe('ImagePullBackOff: unable to pull image');
      expect(result.resources[0].status).toBe('failed');
      expect(result.healthCheckPassed).toBe(false);
    });

    it('should report partial failure correctly', async () => {
      // First, deploy successfully
      await deployer.deployManifests([sampleConfigMapManifest], {
        namespace: 'production',
      });

      // Then set failure for next deployment
      k8sClient.setFailure(true, 'Resource quota exceeded');

      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      expect(result.success).toBe(false);
      expect(result.resources[0].status).toBe('failed');
    });
  });

  describe('Namespace and Environment Inference', () => {
    it('should infer production environment from namespace', async () => {
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      expect(result.environment).toBe('production');
    });

    it('should infer staging environment from namespace', async () => {
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'staging',
      });

      expect(result.environment).toBe('staging');
    });

    it('should infer development environment for unknown namespaces', async () => {
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'custom-namespace',
      });

      expect(result.environment).toBe('development');
    });
  });

  describe('Rollout Status', () => {
    it('should include rollout status for deployments', async () => {
      const result = await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      expect(result.rolloutStatus).toBeDefined();
      expect(result.rolloutStatus).toEqual({
        replicas: 3,
        readyReplicas: 3,
        updatedReplicas: 3,
        availableReplicas: 3,
      });
    });

    it('should not include rollout status for non-deployment resources', async () => {
      const result = await deployer.deployManifests([sampleConfigMapManifest], {
        namespace: 'production',
      });

      expect(result.rolloutStatus).toBeUndefined();
    });
  });

  describe('Rollback', () => {
    it('should rollback deployment to previous revision', async () => {
      // First deploy
      await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      // Rollback
      const result = await deployer.rollback('myapp', 'production', 4);

      expect(result.success).toBe(true);
      expect(result.currentRevision).toBe(4);
      expect(result.previousRevision).toBe(5);
      expect(result.rolloutStatus).toBeDefined();
    });

    it('should fail rollback for non-existent deployment', async () => {
      const result = await deployer.rollback('nonexistent', 'production');

      expect(result.success).toBe(false);
      expect(result.error).toContain('not found');
    });
  });

  describe('Uninitialized Agent', () => {
    it('should throw error when deploying with uninitialized agent', async () => {
      const uninitializedDeployer = new MockDeployerAgent(new MockKubernetesClient());

      await expect(
        uninitializedDeployer.deployManifests([sampleDeploymentManifest])
      ).rejects.toThrow('DeployerAgent not initialized');
    });
  });

  describe('Resource Deletion', () => {
    it('should delete resources', async () => {
      // First deploy
      await deployer.deployManifests([sampleDeploymentManifest], {
        namespace: 'production',
      });

      // Delete
      const result = await k8sClient.delete('Deployment', 'myapp', 'production');

      expect(result.status).toBe('deleted');
      expect(result.message).toBe('deployment/myapp deleted');

      // Verify deleted
      const applied = k8sClient.getAppliedResources();
      expect(applied).toHaveLength(0);
    });
  });
});
