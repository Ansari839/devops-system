/**
 * Deployment Monitor
 *
 * T108: Monitors deployment health and timeouts.
 */

import { getLogger, EventEmitter, type EventHandler, type EventType } from '@devops/core';
import type { KubernetesClient, RolloutStatus } from './kubernetes-client.js';

const logger = getLogger().child({ component: 'DeploymentMonitor' });

/** Health check status */
export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown';

/** Health check result */
export interface HealthCheckResult {
  status: HealthStatus;
  timestamp: string;
  endpoint?: string;
  responseTime?: number;
  statusCode?: number;
  error?: string;
  checks: Record<string, boolean>;
}

/** Deployment health */
export interface DeploymentHealth {
  deploymentName: string;
  namespace: string;
  status: HealthStatus;
  lastCheck: string;
  rolloutStatus?: RolloutStatus;
  podHealth: {
    ready: number;
    total: number;
    restarts: number;
  };
  endpointHealth?: HealthCheckResult;
  consecutiveFailures: number;
  metadata?: Record<string, unknown>;
}

/** Monitor configuration */
export interface MonitorConfig {
  /** Health check interval in milliseconds */
  checkIntervalMs: number;
  /** Timeout for each health check in milliseconds */
  timeoutMs: number;
  /** Number of consecutive failures before unhealthy */
  failureThreshold: number;
  /** Number of consecutive successes before healthy */
  successThreshold: number;
  /** Initial delay before first check in milliseconds */
  initialDelayMs: number;
  /** Health check endpoint path */
  healthCheckPath?: string;
  /** HTTP method for health check */
  httpMethod?: 'GET' | 'HEAD';
}

/** Default monitor configuration */
const DEFAULT_CONFIG: MonitorConfig = {
  checkIntervalMs: 10000,
  timeoutMs: 5000,
  failureThreshold: 3,
  successThreshold: 1,
  initialDelayMs: 5000,
  healthCheckPath: '/health',
  httpMethod: 'GET',
};

/** Monitor state */
interface MonitorState {
  deploymentName: string;
  namespace: string;
  config: MonitorConfig;
  running: boolean;
  intervalId?: NodeJS.Timeout;
  consecutiveSuccesses: number;
  consecutiveFailures: number;
  lastHealth: DeploymentHealth | null;
}

/**
 * DeploymentMonitor - Monitors deployment health with timeouts.
 */
export class DeploymentMonitor {
  private k8sClient?: KubernetesClient;
  private monitors: Map<string, MonitorState> = new Map();
  private eventEmitter: EventEmitter;

  constructor(k8sClient?: KubernetesClient) {
    this.k8sClient = k8sClient;
    this.eventEmitter = new EventEmitter();
  }

  /**
   * Set Kubernetes client.
   */
  setKubernetesClient(client: KubernetesClient): void {
    this.k8sClient = client;
  }

  /**
   * Start monitoring a deployment.
   */
  startMonitoring(
    deploymentName: string,
    namespace: string,
    config: Partial<MonitorConfig> = {}
  ): void {
    const key = this.monitorKey(deploymentName, namespace);

    if (this.monitors.has(key)) {
      logger.warn({ deploymentName, namespace }, 'Monitor already exists');
      return;
    }

    const fullConfig: MonitorConfig = { ...DEFAULT_CONFIG, ...config };

    const state: MonitorState = {
      deploymentName,
      namespace,
      config: fullConfig,
      running: true,
      consecutiveSuccesses: 0,
      consecutiveFailures: 0,
      lastHealth: null,
    };

    this.monitors.set(key, state);

    logger.info(
      { deploymentName, namespace, config: fullConfig },
      'Starting deployment monitor'
    );

    // Start with initial delay
    setTimeout(() => {
      if (state.running) {
        this.runHealthCheck(key);
        state.intervalId = setInterval(
          () => this.runHealthCheck(key),
          fullConfig.checkIntervalMs
        );
      }
    }, fullConfig.initialDelayMs);
  }

  /**
   * Stop monitoring a deployment.
   */
  stopMonitoring(deploymentName: string, namespace: string): void {
    const key = this.monitorKey(deploymentName, namespace);
    const state = this.monitors.get(key);

    if (!state) {
      return;
    }

    state.running = false;
    if (state.intervalId) {
      clearInterval(state.intervalId);
    }

    this.monitors.delete(key);

    logger.info({ deploymentName, namespace }, 'Stopped deployment monitor');
  }

  /**
   * Stop all monitors.
   */
  stopAll(): void {
    for (const [key, state] of this.monitors) {
      state.running = false;
      if (state.intervalId) {
        clearInterval(state.intervalId);
      }
    }
    this.monitors.clear();
    logger.info('Stopped all deployment monitors');
  }

  /**
   * Run a health check for a monitored deployment.
   */
  private async runHealthCheck(key: string): Promise<void> {
    const state = this.monitors.get(key);
    if (!state || !state.running) {
      return;
    }

    try {
      const health = await this.checkDeploymentHealth(
        state.deploymentName,
        state.namespace,
        state.config
      );

      // Update consecutive counters
      if (health.status === 'healthy') {
        state.consecutiveSuccesses++;
        state.consecutiveFailures = 0;
      } else if (health.status === 'unhealthy') {
        state.consecutiveFailures++;
        state.consecutiveSuccesses = 0;
      }

      health.consecutiveFailures = state.consecutiveFailures;
      state.lastHealth = health;

      // Emit health event
      this.emitEvent('deployment_health', {
        deploymentName: state.deploymentName,
        namespace: state.namespace,
        health,
      });

      // Check thresholds
      if (state.consecutiveFailures >= state.config.failureThreshold) {
        this.emitEvent('deployment_unhealthy', {
          deploymentName: state.deploymentName,
          namespace: state.namespace,
          health,
          message: `Deployment unhealthy after ${state.consecutiveFailures} consecutive failures`,
        });
      }
    } catch (error) {
      logger.error(
        { deploymentName: state.deploymentName, error },
        'Health check failed'
      );
      state.consecutiveFailures++;
    }
  }

  /**
   * Check deployment health.
   */
  async checkDeploymentHealth(
    deploymentName: string,
    namespace: string,
    config: MonitorConfig = DEFAULT_CONFIG
  ): Promise<DeploymentHealth> {
    const timestamp = new Date().toISOString();

    // Get rollout status
    let rolloutStatus: RolloutStatus | undefined;
    let podHealth = { ready: 0, total: 0, restarts: 0 };

    if (this.k8sClient && this.k8sClient.isConnected()) {
      rolloutStatus = (await this.k8sClient.getRolloutStatus(deploymentName, namespace)) ?? undefined;

      if (rolloutStatus) {
        podHealth = {
          ready: rolloutStatus.readyReplicas,
          total: rolloutStatus.replicas,
          restarts: 0, // Would need additional API call
        };
      }
    }

    // Perform HTTP health check if path configured
    let endpointHealth: HealthCheckResult | undefined;
    if (config.healthCheckPath) {
      endpointHealth = await this.httpHealthCheck(
        deploymentName,
        namespace,
        config.healthCheckPath,
        config.timeoutMs
      );
    }

    // Determine overall status
    let status: HealthStatus = 'unknown';

    if (rolloutStatus) {
      if (rolloutStatus.readyReplicas === rolloutStatus.replicas && rolloutStatus.replicas > 0) {
        status = 'healthy';
      } else if (rolloutStatus.readyReplicas > 0) {
        status = 'degraded';
      } else {
        status = 'unhealthy';
      }
    }

    // Override with endpoint health if available
    if (endpointHealth) {
      if (endpointHealth.status === 'unhealthy') {
        status = 'unhealthy';
      } else if (endpointHealth.status === 'degraded' && status === 'healthy') {
        status = 'degraded';
      }
    }

    return {
      deploymentName,
      namespace,
      status,
      lastCheck: timestamp,
      rolloutStatus,
      podHealth,
      endpointHealth,
      consecutiveFailures: 0, // Will be set by caller
    };
  }

  /**
   * Perform HTTP health check.
   */
  private async httpHealthCheck(
    deploymentName: string,
    namespace: string,
    path: string,
    timeoutMs: number
  ): Promise<HealthCheckResult> {
    const timestamp = new Date().toISOString();

    try {
      // In production: Make actual HTTP request to service endpoint
      // This is a mock implementation

      // Simulate health check
      const startTime = Date.now();
      await new Promise(resolve => setTimeout(resolve, 50)); // Simulate network delay
      const responseTime = Date.now() - startTime;

      return {
        status: 'healthy',
        timestamp,
        endpoint: `http://${deploymentName}.${namespace}.svc.cluster.local${path}`,
        responseTime,
        statusCode: 200,
        checks: {
          database: true,
          cache: true,
          external_api: true,
        },
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        timestamp,
        endpoint: `http://${deploymentName}.${namespace}.svc.cluster.local${path}`,
        error: error instanceof Error ? error.message : 'Health check failed',
        checks: {},
      };
    }
  }

  /**
   * Wait for deployment to become healthy.
   */
  async waitForHealthy(
    deploymentName: string,
    namespace: string,
    timeoutMs: number = 300000,
    checkIntervalMs: number = 5000
  ): Promise<{
    healthy: boolean;
    health?: DeploymentHealth;
    error?: string;
    durationMs: number;
  }> {
    const startTime = Date.now();
    const deadline = startTime + timeoutMs;

    logger.info(
      { deploymentName, namespace, timeoutMs },
      'Waiting for deployment to become healthy'
    );

    while (Date.now() < deadline) {
      try {
        const health = await this.checkDeploymentHealth(deploymentName, namespace);

        if (health.status === 'healthy') {
          return {
            healthy: true,
            health,
            durationMs: Date.now() - startTime,
          };
        }

        logger.debug(
          { deploymentName, status: health.status },
          'Deployment not yet healthy, waiting'
        );

        await new Promise(resolve => setTimeout(resolve, checkIntervalMs));
      } catch (error) {
        logger.warn(
          { deploymentName, error },
          'Health check error during wait'
        );
      }
    }

    const finalHealth = await this.checkDeploymentHealth(deploymentName, namespace);

    return {
      healthy: false,
      health: finalHealth,
      error: `Deployment did not become healthy within ${timeoutMs}ms`,
      durationMs: Date.now() - startTime,
    };
  }

  /**
   * Get current health for a deployment.
   */
  getHealth(deploymentName: string, namespace: string): DeploymentHealth | null {
    const key = this.monitorKey(deploymentName, namespace);
    return this.monitors.get(key)?.lastHealth ?? null;
  }

  /**
   * Get all monitored deployments.
   */
  getMonitoredDeployments(): Array<{ deploymentName: string; namespace: string; health: DeploymentHealth | null }> {
    const result: Array<{ deploymentName: string; namespace: string; health: DeploymentHealth | null }> = [];

    for (const state of this.monitors.values()) {
      result.push({
        deploymentName: state.deploymentName,
        namespace: state.namespace,
        health: state.lastHealth,
      });
    }

    return result;
  }

  /**
   * Subscribe to events.
   */
  on(eventType: EventType, handler: EventHandler): void {
    this.eventEmitter.on(eventType, handler);
  }

  /**
   * Unsubscribe from events.
   */
  off(eventType: EventType, handler: EventHandler): void {
    this.eventEmitter.off(eventType, handler);
  }

  /**
   * Emit an event.
   */
  private emitEvent(eventType: EventType, data: Record<string, unknown>): void {
    this.eventEmitter.emit({
      type: eventType,
      source: 'deployment_monitor',
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Generate monitor key.
   */
  private monitorKey(deploymentName: string, namespace: string): string {
    return `${namespace}/${deploymentName}`;
  }

  /**
   * Reset monitor state (for testing).
   */
  reset(): void {
    this.stopAll();
  }
}

/**
 * Create a new DeploymentMonitor.
 */
export function createDeploymentMonitor(k8sClient?: KubernetesClient): DeploymentMonitor {
  return new DeploymentMonitor(k8sClient);
}
