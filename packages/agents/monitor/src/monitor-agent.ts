/**
 * Monitor Agent
 *
 * T115: Agent responsible for health checks, metrics collection, and alerting.
 */

import type { AgentType } from '@devops/core';
import { BaseAgent, type TaskContext, type TaskResult, getLogger, createReport, type Report } from '@devops/core';
import {
  HealthChecker,
  getHealthChecker,
  type HttpHealthCheckConfig,
  type HealthCheckResult,
  type AggregatedHealth,
} from './health-checker.js';
import {
  MetricsCollector,
  getMetricsCollector,
  type ScrapeConfig,
  type CollectedMetric,
  type ScrapeResult,
} from './metrics-collector.js';
import {
  AlertChecker,
  getAlertChecker,
  type AlertRule,
  type Alert,
  type AlertSummary,
  type AlertEvaluationResult,
} from './alert-checker.js';

const logger = getLogger().child({ component: 'MonitorAgent' });

/** Monitor task types */
export type MonitorTaskType =
  | 'check_health'
  | 'collect_metrics'
  | 'evaluate_alerts'
  | 'get_status'
  | 'configure_alerts';

/** Health check task inputs */
export interface CheckHealthInputs {
  taskType: 'check_health';
  /** Endpoints to check */
  endpoints: HttpHealthCheckConfig[];
  /** Return cached results if available */
  useCache?: boolean;
}

/** Metrics collection task inputs */
export interface CollectMetricsInputs {
  taskType: 'collect_metrics';
  /** Scrape targets */
  targets: ScrapeConfig[];
  /** Query existing metrics instead of scraping */
  query?: {
    name: string;
    labels?: Record<string, string>;
  };
}

/** Alert evaluation task inputs */
export interface EvaluateAlertsInputs {
  taskType: 'evaluate_alerts';
  /** Metrics to evaluate (if not provided, uses cached) */
  metrics?: CollectedMetric[];
}

/** Status query task inputs */
export interface GetStatusInputs {
  taskType: 'get_status';
  /** Include detailed alerts */
  includeAlerts?: boolean;
  /** Include metrics summary */
  includeMetrics?: boolean;
  /** Include health history */
  includeHealth?: boolean;
}

/** Alert configuration task inputs */
export interface ConfigureAlertsInputs {
  taskType: 'configure_alerts';
  /** Rules to add */
  addRules?: AlertRule[];
  /** Rules to remove (by name) */
  removeRules?: string[];
  /** Rules to enable (by name) */
  enableRules?: string[];
  /** Rules to disable (by name) */
  disableRules?: string[];
}

/** Monitor outputs */
export interface MonitorOutputs {
  health?: AggregatedHealth;
  healthResults?: HealthCheckResult[];
  metrics?: CollectedMetric[];
  scrapeResults?: ScrapeResult[];
  alertEvaluations?: AlertEvaluationResult[];
  firingAlerts?: Alert[];
  alertSummary?: AlertSummary;
  status?: MonitorStatus;
  error?: string;
}

/** Monitor status */
export interface MonitorStatus {
  healthChecker: {
    cachedEndpoints: number;
  };
  metricsCollector: {
    targets: string[];
    metricNames: string[];
  };
  alertChecker: {
    ruleCount: number;
    firingCount: number;
    pendingCount: number;
    summary: AlertSummary;
  };
}

/**
 * MonitorAgent - Handles health checks, metrics collection, and alerting.
 */
export class MonitorAgent extends BaseAgent {
  readonly type: AgentType = 'monitor';

  private healthChecker: HealthChecker;
  private metricsCollector: MetricsCollector;
  private alertChecker: AlertChecker;

  /** Auto-evaluation interval handle */
  private autoEvalInterval: NodeJS.Timeout | null = null;

  constructor() {
    super({
      taskTimeoutMs: 120000, // 2 minutes for monitoring tasks
      maxConcurrency: 5,
    });

    this.healthChecker = getHealthChecker();
    this.metricsCollector = getMetricsCollector();
    this.alertChecker = getAlertChecker();
  }

  /**
   * Initialize the monitor agent.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Monitor Agent');

    // Subscribe to alert events
    this.alertChecker.on('alert_firing', (event) => {
      logger.warn({ alert: event.data.alert }, 'Alert firing');
    });

    this.alertChecker.on('alert_resolved', (event) => {
      logger.info({ alert: event.data.alert }, 'Alert resolved');
    });

    logger.info('Monitor Agent initialized');
  }

  /**
   * Stop the monitor agent.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Monitor Agent');

    // Stop auto-evaluation
    if (this.autoEvalInterval) {
      clearInterval(this.autoEvalInterval);
      this.autoEvalInterval = null;
    }

    // Clear caches
    this.healthChecker.clearCache();
    this.metricsCollector.reset();
    this.alertChecker.clearAlerts();

    logger.info('Monitor Agent stopped');
  }

  /**
   * Execute a monitor task.
   */
  protected async execute(context: TaskContext): Promise<TaskResult> {
    const taskType = context.inputs.taskType as MonitorTaskType;

    logger.debug({ taskId: context.taskId, taskType }, 'Executing monitor task');

    switch (taskType) {
      case 'check_health':
        return this.checkHealth(context.inputs as unknown as CheckHealthInputs);

      case 'collect_metrics':
        return this.collectMetrics(context.inputs as unknown as CollectMetricsInputs);

      case 'evaluate_alerts':
        return this.evaluateAlerts(context.inputs as unknown as EvaluateAlertsInputs);

      case 'get_status':
        return this.getStatus(context.inputs as unknown as GetStatusInputs);

      case 'configure_alerts':
        return this.configureAlerts(context.inputs as unknown as ConfigureAlertsInputs);

      default:
        // Try to infer from inputs
        if ('endpoints' in context.inputs) {
          return this.checkHealth(context.inputs as unknown as CheckHealthInputs);
        }
        if ('targets' in context.inputs) {
          return this.collectMetrics(context.inputs as unknown as CollectMetricsInputs);
        }

        return {
          status: 'failure',
          outputs: {
            error: `Unknown monitor task type: ${taskType}`,
          },
        };
    }
  }

  /**
   * Check health of endpoints.
   */
  private async checkHealth(inputs: CheckHealthInputs): Promise<TaskResult> {
    const { endpoints, useCache = false } = inputs;

    logger.info({ endpointCount: endpoints.length }, 'Checking endpoint health');

    try {
      // Check for cached results if requested
      if (useCache) {
        const cachedResults: HealthCheckResult[] = [];
        const uncachedEndpoints: HttpHealthCheckConfig[] = [];

        for (const endpoint of endpoints) {
          const cached = this.healthChecker.getCachedResult(endpoint.url);
          if (cached) {
            cachedResults.push(cached);
          } else {
            uncachedEndpoints.push(endpoint);
          }
        }

        if (uncachedEndpoints.length === 0) {
          // All results from cache
          const health = this.aggregateHealthResults(cachedResults);
          return {
            status: health.overallStatus === 'healthy' ? 'success' : 'partial',
            outputs: {
              health,
              healthResults: cachedResults,
            },
          };
        }

        // Check remaining endpoints
        const freshHealth = await this.healthChecker.checkEndpoints(uncachedEndpoints);
        const allResults = [...cachedResults, ...freshHealth.endpoints];
        const health = this.aggregateHealthResults(allResults);

        return {
          status: health.overallStatus === 'healthy' ? 'success' : 'partial',
          outputs: {
            health,
            healthResults: allResults,
          },
        };
      }

      // Fresh check for all endpoints
      const health = await this.healthChecker.checkEndpoints(endpoints);

      logger.info(
        {
          overallStatus: health.overallStatus,
          healthy: health.healthy,
          unhealthy: health.unhealthy,
        },
        'Health check completed'
      );

      return {
        status: health.overallStatus === 'healthy' ? 'success' : 'partial',
        outputs: {
          health,
          healthResults: health.endpoints,
        },
      };
    } catch (error) {
      logger.error({ error }, 'Health check error');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Health check failed',
        },
        errors: [
          {
            code: 'HEALTH_CHECK_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Collect metrics from targets.
   */
  private async collectMetrics(inputs: CollectMetricsInputs): Promise<TaskResult> {
    const { targets, query } = inputs;

    // If query is provided, return cached metrics
    if (query) {
      const metrics = this.metricsCollector.queryMetrics({
        name: query.name,
        labels: query.labels,
      });

      return {
        status: 'success',
        outputs: {
          metrics,
        },
      };
    }

    logger.info({ targetCount: targets.length }, 'Collecting metrics');

    try {
      const scrapeResults: ScrapeResult[] = [];
      const allMetrics: CollectedMetric[] = [];

      // Scrape all targets in parallel
      const promises = targets.map((target) => this.metricsCollector.scrape(target));
      const results = await Promise.allSettled(promises);

      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        if (result.status === 'fulfilled') {
          scrapeResults.push(result.value);
          allMetrics.push(...result.value.metrics);
        } else {
          scrapeResults.push({
            success: false,
            target: targets[i].url,
            metrics: [],
            scrapeDurationMs: 0,
            samplesScraped: 0,
            error: result.reason?.message ?? 'Scrape failed',
            lastScrape: new Date().toISOString(),
          });
        }
      }

      const successCount = scrapeResults.filter((r) => r.success).length;
      logger.info(
        {
          targetCount: targets.length,
          successCount,
          metricCount: allMetrics.length,
        },
        'Metrics collection completed'
      );

      return {
        status: successCount === targets.length ? 'success' : 'partial',
        outputs: {
          metrics: allMetrics,
          scrapeResults,
        },
      };
    } catch (error) {
      logger.error({ error }, 'Metrics collection error');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Metrics collection failed',
        },
        errors: [
          {
            code: 'METRICS_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Evaluate alert rules against metrics.
   */
  private async evaluateAlerts(inputs: EvaluateAlertsInputs): Promise<TaskResult> {
    const { metrics } = inputs;

    logger.debug('Evaluating alerts');

    try {
      // Use provided metrics or get all cached metrics
      const metricsToEvaluate = metrics ?? this.getAllCachedMetrics();

      if (metricsToEvaluate.length === 0) {
        return {
          status: 'success',
          outputs: {
            alertEvaluations: [],
            firingAlerts: [],
            alertSummary: this.alertChecker.getSummary(),
          },
        };
      }

      // Evaluate all rules
      const evaluations = this.alertChecker.evaluate(metricsToEvaluate);
      const firingAlerts = this.alertChecker.getFiringAlerts();
      const summary = this.alertChecker.getSummary();

      logger.info(
        {
          rulesEvaluated: evaluations.length,
          firingCount: firingAlerts.length,
        },
        'Alert evaluation completed'
      );

      return {
        status: firingAlerts.length > 0 ? 'partial' : 'success',
        outputs: {
          alertEvaluations: evaluations,
          firingAlerts,
          alertSummary: summary,
        },
      };
    } catch (error) {
      logger.error({ error }, 'Alert evaluation error');
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Alert evaluation failed',
        },
        errors: [
          {
            code: 'ALERT_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Get current monitor status.
   */
  private async getStatus(inputs: GetStatusInputs): Promise<TaskResult> {
    const { includeAlerts = true, includeMetrics = true, includeHealth = true } = inputs;

    const status: MonitorStatus = {
      healthChecker: {
        cachedEndpoints: 0, // Would need to track this
      },
      metricsCollector: {
        targets: this.metricsCollector.getTargets(),
        metricNames: this.metricsCollector.getMetricNames(),
      },
      alertChecker: {
        ruleCount: this.alertChecker.getRules().length,
        firingCount: this.alertChecker.getFiringAlerts().length,
        pendingCount: this.alertChecker.getSummary().pending,
        summary: this.alertChecker.getSummary(),
      },
    };

    const outputs: MonitorOutputs = { status };

    if (includeAlerts) {
      outputs.firingAlerts = this.alertChecker.getFiringAlerts();
      outputs.alertSummary = this.alertChecker.getSummary();
    }

    if (includeMetrics) {
      outputs.metrics = this.getAllCachedMetrics();
    }

    return {
      status: 'success',
      outputs,
    };
  }

  /**
   * Configure alert rules.
   */
  private async configureAlerts(inputs: ConfigureAlertsInputs): Promise<TaskResult> {
    const { addRules, removeRules, enableRules, disableRules } = inputs;

    logger.info(
      {
        addCount: addRules?.length ?? 0,
        removeCount: removeRules?.length ?? 0,
      },
      'Configuring alerts'
    );

    try {
      // Add new rules
      if (addRules) {
        for (const rule of addRules) {
          this.alertChecker.addRule(rule);
        }
      }

      // Remove rules
      if (removeRules) {
        for (const ruleName of removeRules) {
          this.alertChecker.removeRule(ruleName);
        }
      }

      // Enable rules
      if (enableRules) {
        for (const ruleName of enableRules) {
          this.alertChecker.setRuleEnabled(ruleName, true);
        }
      }

      // Disable rules
      if (disableRules) {
        for (const ruleName of disableRules) {
          this.alertChecker.setRuleEnabled(ruleName, false);
        }
      }

      return {
        status: 'success',
        outputs: {
          alertSummary: this.alertChecker.getSummary(),
        },
      };
    } catch (error) {
      return {
        status: 'failure',
        outputs: {
          error: error instanceof Error ? error.message : 'Configuration failed',
        },
        errors: [
          {
            code: 'CONFIG_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Aggregate health results into summary.
   */
  private aggregateHealthResults(results: HealthCheckResult[]): AggregatedHealth {
    const healthy = results.filter((r) => r.status === 'healthy').length;
    const degraded = results.filter((r) => r.status === 'degraded').length;
    const unhealthy = results.filter((r) => r.status === 'unhealthy').length;
    const unknown = results.filter((r) => r.status === 'unknown').length;

    let overallStatus: 'healthy' | 'degraded' | 'unhealthy' | 'unknown';
    if (unhealthy > 0 || unknown > 0) {
      overallStatus = unhealthy === results.length ? 'unhealthy' : 'degraded';
    } else if (degraded > 0) {
      overallStatus = 'degraded';
    } else {
      overallStatus = 'healthy';
    }

    return {
      overallStatus,
      endpoints: results,
      totalChecked: results.length,
      healthy,
      degraded,
      unhealthy,
      unknown,
      durationMs: 0,
    };
  }

  /**
   * Get all cached metrics from all targets.
   */
  private getAllCachedMetrics(): CollectedMetric[] {
    const allMetrics: CollectedMetric[] = [];
    for (const target of this.metricsCollector.getTargets()) {
      allMetrics.push(...this.metricsCollector.getCachedMetrics(target));
    }
    return allMetrics;
  }

  /**
   * Start automatic alert evaluation at interval.
   */
  startAutoEvaluation(intervalMs: number = 60000): void {
    this.stopAutoEvaluation();
    this.autoEvalInterval = setInterval(async () => {
      const metrics = this.getAllCachedMetrics();
      if (metrics.length > 0) {
        this.alertChecker.evaluate(metrics);
      }
    }, intervalMs);
    logger.info({ intervalMs }, 'Auto-evaluation started');
  }

  /**
   * Stop automatic alert evaluation.
   */
  stopAutoEvaluation(): void {
    if (this.autoEvalInterval) {
      clearInterval(this.autoEvalInterval);
      this.autoEvalInterval = null;
      logger.info('Auto-evaluation stopped');
    }
  }

  /**
   * Get the health checker.
   */
  getHealthChecker(): HealthChecker {
    return this.healthChecker;
  }

  /**
   * Get the metrics collector.
   */
  getMetricsCollector(): MetricsCollector {
    return this.metricsCollector;
  }

  /**
   * Get the alert checker.
   */
  getAlertChecker(): AlertChecker {
    return this.alertChecker;
  }

  /**
   * Generate monitoring report.
   */
  generateReport(
    taskId: string,
    status: 'success' | 'failure' | 'partial',
    outputs: MonitorOutputs,
    startedAt: string,
    durationMs: number
  ): Report {
    return createReport({
      taskId,
      agent: 'monitor',
      status,
      startedAt,
      completedAt: new Date().toISOString(),
      inputs: {},
      outputs,
      metrics: {
        durationMs,
      },
    });
  }
}

// Singleton instance
let monitorInstance: MonitorAgent | null = null;

/**
 * Get the Monitor Agent instance.
 */
export function getMonitorAgent(): MonitorAgent {
  if (!monitorInstance) {
    monitorInstance = new MonitorAgent();
  }
  return monitorInstance;
}

/**
 * Create a new Monitor Agent (for testing).
 */
export function createMonitorAgent(): MonitorAgent {
  return new MonitorAgent();
}
