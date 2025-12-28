/**
 * Health Checker
 *
 * T116: Endpoint health check functionality.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'HealthChecker' });

/** Health status */
export type HealthStatus = 'healthy' | 'degraded' | 'unhealthy' | 'unknown';

/** Component health check result */
export interface ComponentCheck {
  name: string;
  status: HealthStatus;
  responseTimeMs?: number;
  message?: string;
  lastChecked?: string;
}

/** HTTP health check configuration */
export interface HttpHealthCheckConfig {
  url: string;
  method?: 'GET' | 'HEAD';
  timeoutMs?: number;
  expectedStatus?: number[];
  headers?: Record<string, string>;
  body?: string;
}

/** Health check result */
export interface HealthCheckResult {
  url: string;
  status: HealthStatus;
  statusCode?: number;
  responseTimeMs: number;
  lastChecked: string;
  checks?: ComponentCheck[];
  error?: string;
}

/** Aggregated health status */
export interface AggregatedHealth {
  overallStatus: HealthStatus;
  endpoints: HealthCheckResult[];
  totalChecked: number;
  healthy: number;
  degraded: number;
  unhealthy: number;
  unknown: number;
  durationMs: number;
}

/** Default timeout in milliseconds */
const DEFAULT_TIMEOUT_MS = 5000;

/** Default expected status codes */
const DEFAULT_EXPECTED_STATUS = [200, 204];

/**
 * HealthChecker - Checks endpoint health.
 *
 * In production, this would use fetch or axios to make HTTP requests.
 */
export class HealthChecker {
  private defaultTimeoutMs: number;
  private cache: Map<string, HealthCheckResult> = new Map();

  constructor(defaultTimeoutMs = DEFAULT_TIMEOUT_MS) {
    this.defaultTimeoutMs = defaultTimeoutMs;
  }

  /**
   * Check a single endpoint.
   */
  async checkEndpoint(config: HttpHealthCheckConfig): Promise<HealthCheckResult> {
    const startTime = Date.now();
    const now = new Date().toISOString();
    const expectedStatus = config.expectedStatus ?? DEFAULT_EXPECTED_STATUS;

    logger.debug({ url: config.url }, 'Checking endpoint health');

    try {
      // In production: Use fetch or axios
      const response = await this.mockFetch(config);
      const responseTimeMs = Date.now() - startTime;

      if (response.error) {
        const result: HealthCheckResult = {
          url: config.url,
          status: 'unhealthy',
          responseTimeMs,
          lastChecked: now,
          error: response.error,
        };
        this.cache.set(config.url, result);
        return result;
      }

      const isHealthy = expectedStatus.includes(response.statusCode);
      let checks: ComponentCheck[] | undefined;

      // Parse component checks from response body
      if (response.body?.checks) {
        checks = this.parseComponentChecks(response.body.checks as Record<string, unknown>);
      }

      // Determine status
      let status: HealthStatus = isHealthy ? 'healthy' : 'unhealthy';
      if (isHealthy && checks) {
        const unhealthyCount = checks.filter(c => c.status === 'unhealthy').length;
        const degradedCount = checks.filter(c => c.status === 'degraded').length;

        if (unhealthyCount > 0) {
          status = 'degraded';
        } else if (degradedCount > 0) {
          status = 'degraded';
        }
      }

      const result: HealthCheckResult = {
        url: config.url,
        status,
        statusCode: response.statusCode,
        responseTimeMs,
        lastChecked: now,
        checks,
      };

      this.cache.set(config.url, result);
      return result;
    } catch (error) {
      const result: HealthCheckResult = {
        url: config.url,
        status: 'unhealthy',
        responseTimeMs: Date.now() - startTime,
        lastChecked: now,
        error: error instanceof Error ? error.message : 'Health check failed',
      };
      this.cache.set(config.url, result);
      return result;
    }
  }

  /**
   * Check multiple endpoints.
   */
  async checkEndpoints(configs: HttpHealthCheckConfig[]): Promise<AggregatedHealth> {
    const startTime = Date.now();
    const results: HealthCheckResult[] = [];

    logger.info({ endpointCount: configs.length }, 'Checking multiple endpoints');

    // Run checks in parallel
    const promises = configs.map(config => this.checkEndpoint(config));
    const settled = await Promise.allSettled(promises);

    for (let i = 0; i < settled.length; i++) {
      const result = settled[i];
      if (result.status === 'fulfilled') {
        results.push(result.value);
      } else {
        results.push({
          url: configs[i].url,
          status: 'unknown',
          responseTimeMs: 0,
          lastChecked: new Date().toISOString(),
          error: result.reason?.message ?? 'Check failed',
        });
      }
    }

    // Calculate statistics
    const healthy = results.filter(r => r.status === 'healthy').length;
    const degraded = results.filter(r => r.status === 'degraded').length;
    const unhealthy = results.filter(r => r.status === 'unhealthy').length;
    const unknown = results.filter(r => r.status === 'unknown').length;

    // Determine overall status
    let overallStatus: HealthStatus;
    if (unhealthy > 0 || unknown > 0) {
      overallStatus = unhealthy === results.length ? 'unhealthy' : 'degraded';
    } else if (degraded > 0) {
      overallStatus = 'degraded';
    } else {
      overallStatus = 'healthy';
    }

    logger.info(
      { overallStatus, healthy, degraded, unhealthy, unknown },
      'Health check completed'
    );

    return {
      overallStatus,
      endpoints: results,
      totalChecked: results.length,
      healthy,
      degraded,
      unhealthy,
      unknown,
      durationMs: Date.now() - startTime,
    };
  }

  /**
   * Get cached health result.
   */
  getCachedResult(url: string): HealthCheckResult | undefined {
    return this.cache.get(url);
  }

  /**
   * Clear cache.
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Parse component checks from response body.
   */
  private parseComponentChecks(checks: Record<string, unknown>): ComponentCheck[] {
    const result: ComponentCheck[] = [];

    for (const [name, data] of Object.entries(checks)) {
      if (typeof data === 'object' && data !== null) {
        const check = data as Record<string, unknown>;
        result.push({
          name,
          status: (check.status as HealthStatus) ?? 'unknown',
          responseTimeMs: check.responseTimeMs as number,
          message: check.message as string,
          lastChecked: new Date().toISOString(),
        });
      } else if (typeof data === 'boolean') {
        result.push({
          name,
          status: data ? 'healthy' : 'unhealthy',
          lastChecked: new Date().toISOString(),
        });
      }
    }

    return result;
  }

  /**
   * Mock fetch for development/testing.
   * In production, replace with actual HTTP client.
   */
  private async mockFetch(config: HttpHealthCheckConfig): Promise<{
    statusCode: number;
    body?: Record<string, unknown>;
    error?: string;
  }> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 50));

    // Mock response based on URL
    if (config.url.includes('/health') || config.url.includes('/ready')) {
      return {
        statusCode: 200,
        body: {
          status: 'healthy',
          checks: {
            database: { status: 'healthy', responseTimeMs: 15 },
            cache: { status: 'healthy', responseTimeMs: 3 },
          },
        },
      };
    }

    return {
      statusCode: 200,
      body: { status: 'ok' },
    };
  }
}

// Singleton instance
let healthCheckerInstance: HealthChecker | null = null;

/**
 * Get HealthChecker singleton.
 */
export function getHealthChecker(): HealthChecker {
  if (!healthCheckerInstance) {
    healthCheckerInstance = new HealthChecker();
  }
  return healthCheckerInstance;
}

/**
 * Create a new HealthChecker (for testing).
 */
export function createHealthChecker(defaultTimeoutMs?: number): HealthChecker {
  return new HealthChecker(defaultTimeoutMs);
}
