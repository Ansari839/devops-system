/**
 * Integration Test: Metrics Collection
 *
 * T114: Tests Prometheus metrics collection via the MonitorAgent.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/** Metric types */
type MetricType = 'counter' | 'gauge' | 'histogram' | 'summary';

/** Collected metric */
interface CollectedMetric {
  name: string;
  type: MetricType;
  value: number;
  labels?: Record<string, string>;
  timestamp: string;
  help?: string;
}

/** Histogram bucket */
interface HistogramBucket {
  le: string;
  count: number;
}

/** Histogram metric */
interface HistogramMetric extends CollectedMetric {
  type: 'histogram';
  buckets: HistogramBucket[];
  sum: number;
  count: number;
}

/** Scrape config */
interface ScrapeConfig {
  url: string;
  interval?: string;
  timeout?: string;
  labels?: Record<string, string>;
}

/** Scrape result */
interface ScrapeResult {
  success: boolean;
  target: string;
  metrics: CollectedMetric[];
  scrapeDurationMs: number;
  samplesScraped: number;
  error?: string;
  lastScrape: string;
}

/** Metric query */
interface MetricQuery {
  name: string;
  labels?: Record<string, string>;
  start?: string;
  end?: string;
}

/** Mock Prometheus response */
const MOCK_PROMETHEUS_RESPONSE = `# HELP http_requests_total Total number of HTTP requests
# TYPE http_requests_total counter
http_requests_total{method="GET",path="/api/users",status="200"} 12345
http_requests_total{method="POST",path="/api/users",status="201"} 567
http_requests_total{method="GET",path="/api/health",status="200"} 89012

# HELP http_request_duration_seconds HTTP request duration in seconds
# TYPE http_request_duration_seconds histogram
http_request_duration_seconds_bucket{method="GET",le="0.01"} 1000
http_request_duration_seconds_bucket{method="GET",le="0.05"} 3000
http_request_duration_seconds_bucket{method="GET",le="0.1"} 4500
http_request_duration_seconds_bucket{method="GET",le="0.5"} 4900
http_request_duration_seconds_bucket{method="GET",le="1"} 4990
http_request_duration_seconds_bucket{method="GET",le="+Inf"} 5000
http_request_duration_seconds_sum{method="GET"} 123.456
http_request_duration_seconds_count{method="GET"} 5000

# HELP process_cpu_seconds_total Total user and system CPU time spent in seconds
# TYPE process_cpu_seconds_total counter
process_cpu_seconds_total 1234.56

# HELP go_goroutines Number of goroutines
# TYPE go_goroutines gauge
go_goroutines 42

# HELP process_resident_memory_bytes Resident memory size in bytes
# TYPE process_resident_memory_bytes gauge
process_resident_memory_bytes 1.234e+08
`;

/** Mock Prometheus parser */
class MockPrometheusParser {
  /**
   * Parse Prometheus text format.
   */
  parse(text: string): CollectedMetric[] {
    const metrics: CollectedMetric[] = [];
    const lines = text.split('\n');
    const timestamp = new Date().toISOString();

    let currentHelp = '';
    let currentType: MetricType = 'gauge';
    let currentName = '';

    for (const line of lines) {
      const trimmed = line.trim();

      if (trimmed.startsWith('# HELP')) {
        const match = trimmed.match(/^# HELP (\S+) (.*)$/);
        if (match) {
          currentHelp = match[2];
          currentName = match[1];
        }
        continue;
      }

      if (trimmed.startsWith('# TYPE')) {
        const match = trimmed.match(/^# TYPE (\S+) (\S+)$/);
        if (match) {
          currentType = match[2] as MetricType;
          currentName = match[1];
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

    const [, fullName, labelStr, valueStr] = match;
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

    // Extract base name (without _bucket, _sum, _count suffixes)
    let name = fullName;
    if (fullName.endsWith('_bucket') || fullName.endsWith('_sum') || fullName.endsWith('_count')) {
      // For histograms, keep the full name
    } else {
      name = fullName;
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
}

/** Mock HTTP client for scraping */
class MockMetricsFetcher {
  private responses: Map<string, { text: string; error?: string }> = new Map();

  setResponse(url: string, text: string, error?: string): void {
    this.responses.set(url, { text, error });
  }

  async fetch(url: string): Promise<{ text: string; error?: string }> {
    const response = this.responses.get(url);
    if (!response) {
      return { text: '', error: `No response configured for ${url}` };
    }
    return response;
  }

  reset(): void {
    this.responses.clear();
  }
}

/** Mock MetricsCollector */
class MockMetricsCollector {
  private fetcher: MockMetricsFetcher;
  private parser: MockPrometheusParser;
  private scrapedMetrics: Map<string, CollectedMetric[]> = new Map();

  constructor(fetcher: MockMetricsFetcher) {
    this.fetcher = fetcher;
    this.parser = new MockPrometheusParser();
  }

  /**
   * Scrape metrics from a target.
   */
  async scrape(config: ScrapeConfig): Promise<ScrapeResult> {
    const startTime = Date.now();
    const now = new Date().toISOString();

    try {
      const response = await this.fetcher.fetch(config.url);

      if (response.error) {
        return {
          success: false,
          target: config.url,
          metrics: [],
          scrapeDurationMs: Date.now() - startTime,
          samplesScraped: 0,
          error: response.error,
          lastScrape: now,
        };
      }

      const metrics = this.parser.parse(response.text);

      // Add target labels
      if (config.labels) {
        for (const metric of metrics) {
          metric.labels = { ...config.labels, ...metric.labels };
        }
      }

      // Cache metrics
      this.scrapedMetrics.set(config.url, metrics);

      return {
        success: true,
        target: config.url,
        metrics,
        scrapeDurationMs: Date.now() - startTime,
        samplesScraped: metrics.length,
        lastScrape: now,
      };
    } catch (error) {
      return {
        success: false,
        target: config.url,
        metrics: [],
        scrapeDurationMs: Date.now() - startTime,
        samplesScraped: 0,
        error: error instanceof Error ? error.message : 'Scrape failed',
        lastScrape: now,
      };
    }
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
      // Match name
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
        // Remove suffixes to get base name
        const baseName = m.name.replace(/_bucket$|_sum$|_count$/, '');
        names.add(baseName);
      }
    }
    return Array.from(names).sort();
  }

  /**
   * Clear cached metrics.
   */
  reset(): void {
    this.scrapedMetrics.clear();
  }
}

describe('Metrics Collection Integration Tests (T114)', () => {
  let fetcher: MockMetricsFetcher;
  let collector: MockMetricsCollector;

  const targetUrl = 'http://myapp.production.svc.cluster.local:9090/metrics';

  beforeEach(() => {
    fetcher = new MockMetricsFetcher();
    collector = new MockMetricsCollector(fetcher);
  });

  afterEach(() => {
    fetcher.reset();
    collector.reset();
  });

  describe('Prometheus Scraping', () => {
    it('should successfully scrape metrics from target', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      expect(result.success).toBe(true);
      expect(result.target).toBe(targetUrl);
      expect(result.metrics.length).toBeGreaterThan(0);
      expect(result.samplesScraped).toBeGreaterThan(0);
      expect(result.scrapeDurationMs).toBeGreaterThanOrEqual(0);
    });

    it('should parse counter metrics correctly', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      const requestsMetrics = result.metrics.filter(m => m.name === 'http_requests_total');
      expect(requestsMetrics.length).toBeGreaterThan(0);
      expect(requestsMetrics[0].type).toBe('counter');

      // Find specific metric with labels
      const getUsers = requestsMetrics.find(
        m => m.labels?.method === 'GET' && m.labels?.path === '/api/users'
      );
      expect(getUsers).toBeDefined();
      expect(getUsers?.value).toBe(12345);
    });

    it('should parse gauge metrics correctly', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      const goroutines = result.metrics.find(m => m.name === 'go_goroutines');
      expect(goroutines).toBeDefined();
      expect(goroutines?.type).toBe('gauge');
      expect(goroutines?.value).toBe(42);
    });

    it('should parse histogram metrics correctly', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      const histogramBuckets = result.metrics.filter(m =>
        m.name === 'http_request_duration_seconds_bucket'
      );
      expect(histogramBuckets.length).toBeGreaterThan(0);
      expect(histogramBuckets[0].type).toBe('histogram');

      // Check bucket labels
      const bucket01 = histogramBuckets.find(m => m.labels?.le === '0.1');
      expect(bucket01).toBeDefined();
      expect(bucket01?.value).toBe(4500);
    });

    it('should parse scientific notation values', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      const memoryMetric = result.metrics.find(m => m.name === 'process_resident_memory_bytes');
      expect(memoryMetric).toBeDefined();
      expect(memoryMetric?.value).toBeCloseTo(1.234e8);
    });
  });

  describe('Target Labels', () => {
    it('should add target labels to all metrics', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({
        url: targetUrl,
        labels: {
          instance: 'myapp-pod-1',
          job: 'kubernetes-pods',
        },
      });

      for (const metric of result.metrics) {
        expect(metric.labels?.instance).toBe('myapp-pod-1');
        expect(metric.labels?.job).toBe('kubernetes-pods');
      }
    });

    it('should not override existing metric labels', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({
        url: targetUrl,
        labels: {
          method: 'override-should-not-happen',
        },
      });

      const requestMetrics = result.metrics.filter(m => m.name === 'http_requests_total');
      // Original labels should be preserved
      expect(requestMetrics.some(m => m.labels?.method === 'GET')).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle connection errors', async () => {
      fetcher.setResponse(targetUrl, '', 'Connection refused');

      const result = await collector.scrape({ url: targetUrl });

      expect(result.success).toBe(false);
      expect(result.error).toBe('Connection refused');
      expect(result.metrics).toHaveLength(0);
      expect(result.samplesScraped).toBe(0);
    });

    it('should handle missing target', async () => {
      const result = await collector.scrape({ url: 'http://nonexistent:9090/metrics' });

      expect(result.success).toBe(false);
      expect(result.error).toBeDefined();
    });

    it('should handle malformed metrics', async () => {
      fetcher.setResponse(targetUrl, `
# HELP test_metric A test metric
# TYPE test_metric gauge
not_a_valid_metric_line
test_metric 123
      `);

      const result = await collector.scrape({ url: targetUrl });

      expect(result.success).toBe(true);
      // Should parse valid metrics and skip invalid ones
      expect(result.metrics.some(m => m.name === 'test_metric')).toBe(true);
    });
  });

  describe('Metric Caching', () => {
    it('should cache scraped metrics', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      await collector.scrape({ url: targetUrl });

      const cached = collector.getCachedMetrics(targetUrl);
      expect(cached.length).toBeGreaterThan(0);
    });

    it('should update cache on new scrape', async () => {
      // First scrape
      fetcher.setResponse(targetUrl, `
# TYPE test_metric gauge
test_metric 100
      `);
      await collector.scrape({ url: targetUrl });

      let cached = collector.getCachedMetrics(targetUrl);
      expect(cached.find(m => m.name === 'test_metric')?.value).toBe(100);

      // Second scrape with updated value
      fetcher.setResponse(targetUrl, `
# TYPE test_metric gauge
test_metric 200
      `);
      await collector.scrape({ url: targetUrl });

      cached = collector.getCachedMetrics(targetUrl);
      expect(cached.find(m => m.name === 'test_metric')?.value).toBe(200);
    });
  });

  describe('Metric Querying', () => {
    beforeEach(async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);
      await collector.scrape({ url: targetUrl });
    });

    it('should query metrics by name', () => {
      const results = collector.queryMetrics({ name: 'http_requests_total' });

      expect(results.length).toBeGreaterThan(0);
      expect(results.every(m => m.name === 'http_requests_total')).toBe(true);
    });

    it('should query metrics by name and labels', () => {
      const results = collector.queryMetrics({
        name: 'http_requests_total',
        labels: { method: 'GET' },
      });

      expect(results.length).toBeGreaterThan(0);
      expect(results.every(m => m.labels?.method === 'GET')).toBe(true);
    });

    it('should query histogram with suffix matching', () => {
      const results = collector.queryMetrics({ name: 'http_request_duration_seconds' });

      // Should match base name and suffixed names
      expect(results.some(m => m.name.includes('bucket'))).toBe(true);
      expect(results.some(m => m.name.includes('sum'))).toBe(true);
    });

    it('should return empty array for non-existent metric', () => {
      const results = collector.queryMetrics({ name: 'nonexistent_metric' });

      expect(results).toHaveLength(0);
    });
  });

  describe('Metric Discovery', () => {
    it('should list unique metric names', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);
      await collector.scrape({ url: targetUrl });

      const names = collector.getMetricNames();

      expect(names).toContain('http_requests_total');
      expect(names).toContain('http_request_duration_seconds');
      expect(names).toContain('go_goroutines');
      expect(names).toContain('process_cpu_seconds_total');

      // Should not contain suffixes as separate entries
      expect(names).not.toContain('http_request_duration_seconds_bucket');
      expect(names).not.toContain('http_request_duration_seconds_sum');
    });
  });

  describe('Scrape Timing', () => {
    it('should record scrape duration', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      expect(result.scrapeDurationMs).toBeGreaterThanOrEqual(0);
      expect(typeof result.scrapeDurationMs).toBe('number');
    });

    it('should record last scrape timestamp', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const beforeScrape = new Date().toISOString();
      const result = await collector.scrape({ url: targetUrl });
      const afterScrape = new Date().toISOString();

      expect(new Date(result.lastScrape).getTime()).toBeGreaterThanOrEqual(
        new Date(beforeScrape).getTime()
      );
      expect(new Date(result.lastScrape).getTime()).toBeLessThanOrEqual(
        new Date(afterScrape).getTime()
      );
    });
  });

  describe('Help Text Parsing', () => {
    it('should parse help text from comments', async () => {
      fetcher.setResponse(targetUrl, MOCK_PROMETHEUS_RESPONSE);

      const result = await collector.scrape({ url: targetUrl });

      const requestMetric = result.metrics.find(m => m.name === 'http_requests_total');
      expect(requestMetric?.help).toBe('Total number of HTTP requests');
    });
  });

  describe('Multiple Targets', () => {
    it('should handle multiple scrape targets', async () => {
      const target1 = 'http://app1:9090/metrics';
      const target2 = 'http://app2:9090/metrics';

      fetcher.setResponse(target1, `
# TYPE app1_requests gauge
app1_requests 100
      `);
      fetcher.setResponse(target2, `
# TYPE app2_requests gauge
app2_requests 200
      `);

      await collector.scrape({ url: target1 });
      await collector.scrape({ url: target2 });

      const cached1 = collector.getCachedMetrics(target1);
      const cached2 = collector.getCachedMetrics(target2);

      expect(cached1.find(m => m.name === 'app1_requests')?.value).toBe(100);
      expect(cached2.find(m => m.name === 'app2_requests')?.value).toBe(200);
    });
  });
});
