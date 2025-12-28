/**
 * Metrics Collector
 *
 * T117: Prometheus metrics scraping functionality.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'MetricsCollector' });

/** Metric types */
export type MetricType = 'counter' | 'gauge' | 'histogram' | 'summary';

/** Collected metric */
export interface CollectedMetric {
  name: string;
  type: MetricType;
  value: number;
  labels?: Record<string, string>;
  timestamp: string;
  help?: string;
}

/** Histogram bucket */
export interface HistogramBucket {
  le: string;
  count: number;
}

/** Scrape configuration */
export interface ScrapeConfig {
  url: string;
  interval?: string;
  timeout?: string;
  labels?: Record<string, string>;
  honorLabels?: boolean;
  honorTimestamps?: boolean;
}

/** Scrape result */
export interface ScrapeResult {
  success: boolean;
  target: string;
  metrics: CollectedMetric[];
  scrapeDurationMs: number;
  samplesScraped: number;
  error?: string;
  lastScrape: string;
}

/** Metric query */
export interface MetricQuery {
  name: string;
  labels?: Record<string, string>;
  start?: string;
  end?: string;
}

/**
 * MetricsCollector - Scrapes and stores Prometheus metrics.
 */
export class MetricsCollector {
  private scrapedMetrics: Map<string, CollectedMetric[]> = new Map();
  private scrapeHistory: Map<string, ScrapeResult[]> = new Map();

  /**
   * Scrape metrics from a target.
   */
  async scrape(config: ScrapeConfig): Promise<ScrapeResult> {
    const startTime = Date.now();
    const now = new Date().toISOString();

    logger.info({ target: config.url }, 'Scraping metrics');

    try {
      // In production: Use fetch to get metrics
      const response = await this.fetchMetrics(config.url);

      if (response.error) {
        const result: ScrapeResult = {
          success: false,
          target: config.url,
          metrics: [],
          scrapeDurationMs: Date.now() - startTime,
          samplesScraped: 0,
          error: response.error,
          lastScrape: now,
        };
        this.addToHistory(config.url, result);
        return result;
      }

      // Parse Prometheus text format
      const metrics = this.parsePrometheusText(response.text);

      // Add target labels
      if (config.labels) {
        for (const metric of metrics) {
          metric.labels = { ...config.labels, ...metric.labels };
        }
      }

      // Cache metrics
      this.scrapedMetrics.set(config.url, metrics);

      const result: ScrapeResult = {
        success: true,
        target: config.url,
        metrics,
        scrapeDurationMs: Date.now() - startTime,
        samplesScraped: metrics.length,
        lastScrape: now,
      };

      this.addToHistory(config.url, result);

      logger.info(
        { target: config.url, samplesScraped: metrics.length },
        'Metrics scraped successfully'
      );

      return result;
    } catch (error) {
      const result: ScrapeResult = {
        success: false,
        target: config.url,
        metrics: [],
        scrapeDurationMs: Date.now() - startTime,
        samplesScraped: 0,
        error: error instanceof Error ? error.message : 'Scrape failed',
        lastScrape: now,
      };
      this.addToHistory(config.url, result);
      return result;
    }
  }

  /**
   * Parse Prometheus text format.
   */
  private parsePrometheusText(text: string): CollectedMetric[] {
    const metrics: CollectedMetric[] = [];
    const lines = text.split('\n');
    const timestamp = new Date().toISOString();

    let currentHelp = '';
    let currentType: MetricType = 'gauge';

    for (const line of lines) {
      const trimmed = line.trim();

      if (trimmed.startsWith('# HELP')) {
        const match = trimmed.match(/^# HELP (\S+) (.*)$/);
        if (match) {
          currentHelp = match[2];
        }
        continue;
      }

      if (trimmed.startsWith('# TYPE')) {
        const match = trimmed.match(/^# TYPE (\S+) (\S+)$/);
        if (match) {
          currentType = match[2] as MetricType;
        }
        continue;
      }

      if (trimmed === '' || trimmed.startsWith('#')) {
        continue;
      }

      // Parse metric line
      const metric = this.parseMetricLine(trimmed, currentType, currentHelp, timestamp);
      if (metric) {
        metrics.push(metric);
      }
    }

    return metrics;
  }

  /**
   * Parse a single metric line.
   */
  private parseMetricLine(
    line: string,
    type: MetricType,
    help: string,
    timestamp: string
  ): CollectedMetric | null {
    // Match: metric_name{labels} value
    const match = line.match(/^([^{}\s]+)(?:\{([^}]*)\})?\s+([^\s]+)$/);
    if (!match) {
      return null;
    }

    const [, name, labelStr, valueStr] = match;
    const value = parseFloat(valueStr);

    if (isNaN(value)) {
      return null;
    }

    // Parse labels
    const labels: Record<string, string> = {};
    if (labelStr) {
      const labelPairs = labelStr.match(/([^=,]+)="([^"]*)"/g);
      if (labelPairs) {
        for (const pair of labelPairs) {
          const [key, val] = pair.split('=');
          labels[key] = val.replace(/"/g, '');
        }
      }
    }

    return {
      name,
      type,
      value,
      labels: Object.keys(labels).length > 0 ? labels : undefined,
      timestamp,
      help,
    };
  }

  /**
   * Fetch metrics from URL.
   * In production, use actual HTTP client.
   */
  private async fetchMetrics(url: string): Promise<{ text: string; error?: string }> {
    // Mock implementation
    await new Promise(resolve => setTimeout(resolve, 50));

    // Return mock Prometheus metrics
    return {
      text: `# HELP http_requests_total Total HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",path="/api/users",status="200"} 12345
http_requests_total{method="POST",path="/api/users",status="201"} 567

# HELP process_cpu_seconds_total Total CPU time
# TYPE process_cpu_seconds_total counter
process_cpu_seconds_total 1234.56

# HELP go_goroutines Current goroutines
# TYPE go_goroutines gauge
go_goroutines 42

# HELP http_request_duration_seconds Request duration
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{le="0.01"} 1000
http_request_duration_seconds_bucket{le="0.1"} 4500
http_request_duration_seconds_bucket{le="1"} 4990
http_request_duration_seconds_bucket{le="+Inf"} 5000
http_request_duration_seconds_sum 123.456
http_request_duration_seconds_count 5000
`,
    };
  }

  /**
   * Add result to history.
   */
  private addToHistory(target: string, result: ScrapeResult): void {
    const history = this.scrapeHistory.get(target) ?? [];
    history.push(result);

    // Keep only last 100 entries
    if (history.length > 100) {
      history.shift();
    }

    this.scrapeHistory.set(target, history);
  }

  /**
   * Get cached metrics for a target.
   */
  getCachedMetrics(target: string): CollectedMetric[] {
    return this.scrapedMetrics.get(target) ?? [];
  }

  /**
   * Query metrics by name and labels.
   */
  queryMetrics(query: MetricQuery): CollectedMetric[] {
    const allMetrics: CollectedMetric[] = [];
    for (const metrics of this.scrapedMetrics.values()) {
      allMetrics.push(...metrics);
    }

    return allMetrics.filter(m => {
      // Match name (including histogram suffixes)
      if (m.name !== query.name && !m.name.startsWith(query.name + '_')) {
        return false;
      }

      // Match labels
      if (query.labels) {
        for (const [key, value] of Object.entries(query.labels)) {
          if (m.labels?.[key] !== value) {
            return false;
          }
        }
      }

      return true;
    });
  }

  /**
   * Get unique metric names.
   */
  getMetricNames(): string[] {
    const names = new Set<string>();
    for (const metrics of this.scrapedMetrics.values()) {
      for (const m of metrics) {
        // Remove histogram suffixes to get base name
        const baseName = m.name.replace(/_bucket$|_sum$|_count$/, '');
        names.add(baseName);
      }
    }
    return Array.from(names).sort();
  }

  /**
   * Get scrape history for a target.
   */
  getScrapeHistory(target: string): ScrapeResult[] {
    return this.scrapeHistory.get(target) ?? [];
  }

  /**
   * Get all targets being scraped.
   */
  getTargets(): string[] {
    return Array.from(this.scrapedMetrics.keys());
  }

  /**
   * Clear cached metrics and history.
   */
  reset(): void {
    this.scrapedMetrics.clear();
    this.scrapeHistory.clear();
  }
}

// Singleton instance
let metricsCollectorInstance: MetricsCollector | null = null;

/**
 * Get MetricsCollector singleton.
 */
export function getMetricsCollector(): MetricsCollector {
  if (!metricsCollectorInstance) {
    metricsCollectorInstance = new MetricsCollector();
  }
  return metricsCollectorInstance;
}

/**
 * Create a new MetricsCollector (for testing).
 */
export function createMetricsCollector(): MetricsCollector {
  return new MetricsCollector();
}
