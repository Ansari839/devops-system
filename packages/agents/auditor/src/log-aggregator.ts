/**
 * Log Aggregator
 *
 * T082: Multi-source log collection for audit trail reconstruction.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'LogAggregator' });

/** Log entry from various sources */
export interface LogEntry {
  /** ISO 8601 timestamp */
  timestamp: string;
  /** Log level */
  level: 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';
  /** Log message */
  message: string;
  /** Associated workflow ID */
  workflowId?: string;
  /** Associated task ID */
  taskId?: string;
  /** Agent type that produced the log */
  agentType?: string;
  /** Agent instance ID */
  agentId?: string;
  /** Additional metadata */
  metadata?: Record<string, unknown>;
  /** Source of the log entry */
  source?: string;
}

/** Log source interface */
export interface LogSource {
  /** Unique source name */
  name: string;
  /** Fetch logs for a specific workflow */
  getLogs(workflowId: string, options?: LogQueryOptions): Promise<LogEntry[]>;
  /** Check if source is available */
  isAvailable(): Promise<boolean>;
}

/** Log query options */
export interface LogQueryOptions {
  /** Start time for log range (ISO 8601) */
  startTime?: string;
  /** End time for log range (ISO 8601) */
  endTime?: string;
  /** Filter by log level (and above) */
  minLevel?: LogEntry['level'];
  /** Limit number of entries */
  limit?: number;
  /** Agent type filter */
  agentType?: string;
}

/** Log aggregation result */
export interface AggregationResult {
  /** Aggregated log entries */
  logs: LogEntry[];
  /** Sources that were queried */
  sources: string[];
  /** Sources that failed */
  failedSources: Array<{ name: string; error: string }>;
  /** Total entries collected */
  totalEntries: number;
  /** Aggregation timestamp */
  aggregatedAt: string;
}

/** Log level priority for filtering */
const LOG_LEVEL_PRIORITY: Record<LogEntry['level'], number> = {
  trace: 0,
  debug: 1,
  info: 2,
  warn: 3,
  error: 4,
  fatal: 5,
};

/**
 * LogAggregator - Collects and aggregates logs from multiple sources.
 */
export class LogAggregator {
  private sources: Map<string, LogSource> = new Map();

  /**
   * Register a log source.
   */
  registerSource(source: LogSource): void {
    if (this.sources.has(source.name)) {
      logger.warn({ source: source.name }, 'Overwriting existing log source');
    }
    this.sources.set(source.name, source);
    logger.info({ source: source.name }, 'Log source registered');
  }

  /**
   * Unregister a log source.
   */
  unregisterSource(name: string): boolean {
    const removed = this.sources.delete(name);
    if (removed) {
      logger.info({ source: name }, 'Log source unregistered');
    }
    return removed;
  }

  /**
   * Get all registered source names.
   */
  getSourceNames(): string[] {
    return Array.from(this.sources.keys());
  }

  /**
   * Aggregate logs from all sources for a workflow.
   */
  async aggregateLogs(
    workflowId: string,
    options?: LogQueryOptions
  ): Promise<AggregationResult> {
    const startTime = Date.now();
    logger.info({ workflowId, options }, 'Starting log aggregation');

    const allLogs: LogEntry[] = [];
    const queriedSources: string[] = [];
    const failedSources: Array<{ name: string; error: string }> = [];

    // Query each source in parallel
    const sourcePromises = Array.from(this.sources.entries()).map(
      async ([name, source]) => {
        try {
          // Check if source is available
          const available = await source.isAvailable();
          if (!available) {
            failedSources.push({ name, error: 'Source not available' });
            return [];
          }

          const logs = await source.getLogs(workflowId, options);
          queriedSources.push(name);

          // Tag logs with source
          return logs.map((log) => ({
            ...log,
            source: name,
          }));
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          logger.warn({ source: name, error: errorMessage }, 'Failed to fetch logs from source');
          failedSources.push({ name, error: errorMessage });
          return [];
        }
      }
    );

    const results = await Promise.all(sourcePromises);

    // Flatten results
    for (const logs of results) {
      allLogs.push(...logs);
    }

    // Apply level filter if specified
    let filteredLogs = allLogs;
    if (options?.minLevel) {
      const minPriority = LOG_LEVEL_PRIORITY[options.minLevel];
      filteredLogs = allLogs.filter(
        (log) => LOG_LEVEL_PRIORITY[log.level] >= minPriority
      );
    }

    // Sort by timestamp
    filteredLogs.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    // Apply limit if specified
    if (options?.limit && filteredLogs.length > options.limit) {
      filteredLogs = filteredLogs.slice(0, options.limit);
    }

    const result: AggregationResult = {
      logs: filteredLogs,
      sources: queriedSources,
      failedSources,
      totalEntries: filteredLogs.length,
      aggregatedAt: new Date().toISOString(),
    };

    logger.info(
      {
        workflowId,
        totalEntries: result.totalEntries,
        sourcesQueried: queriedSources.length,
        sourcesFailed: failedSources.length,
        durationMs: Date.now() - startTime,
      },
      'Log aggregation completed'
    );

    return result;
  }

  /**
   * Aggregate logs for a date range (for compliance reports).
   */
  async aggregateByDateRange(
    startDate: string,
    endDate: string,
    options?: Omit<LogQueryOptions, 'startTime' | 'endTime'>
  ): Promise<AggregationResult> {
    logger.info({ startDate, endDate }, 'Aggregating logs by date range');

    const allLogs: LogEntry[] = [];
    const queriedSources: string[] = [];
    const failedSources: Array<{ name: string; error: string }> = [];

    // Query each source with date range
    const queryOptions: LogQueryOptions = {
      ...options,
      startTime: new Date(startDate).toISOString(),
      endTime: new Date(endDate + 'T23:59:59.999Z').toISOString(),
    };

    for (const [name, source] of this.sources) {
      try {
        const available = await source.isAvailable();
        if (!available) {
          failedSources.push({ name, error: 'Source not available' });
          continue;
        }

        // For date range queries, we need to query without workflowId filter
        // This is implementation-specific per source
        const logs = await source.getLogs('*', queryOptions);
        queriedSources.push(name);

        allLogs.push(
          ...logs.map((log) => ({
            ...log,
            source: name,
          }))
        );
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        failedSources.push({ name, error: errorMessage });
      }
    }

    // Sort and filter
    let filteredLogs = allLogs.sort(
      (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
    );

    if (options?.limit && filteredLogs.length > options.limit) {
      filteredLogs = filteredLogs.slice(0, options.limit);
    }

    return {
      logs: filteredLogs,
      sources: queriedSources,
      failedSources,
      totalEntries: filteredLogs.length,
      aggregatedAt: new Date().toISOString(),
    };
  }
}

/**
 * In-memory log source for testing and simple deployments.
 */
export class InMemoryLogSource implements LogSource {
  readonly name = 'in-memory';
  private logs: LogEntry[] = [];

  async getLogs(workflowId: string, options?: LogQueryOptions): Promise<LogEntry[]> {
    let filtered = this.logs;

    // Filter by workflowId
    if (workflowId !== '*') {
      filtered = filtered.filter((log) => log.workflowId === workflowId);
    }

    // Filter by time range
    if (options?.startTime) {
      const start = new Date(options.startTime).getTime();
      filtered = filtered.filter((log) => new Date(log.timestamp).getTime() >= start);
    }

    if (options?.endTime) {
      const end = new Date(options.endTime).getTime();
      filtered = filtered.filter((log) => new Date(log.timestamp).getTime() <= end);
    }

    // Filter by agent type
    if (options?.agentType) {
      filtered = filtered.filter((log) => log.agentType === options.agentType);
    }

    return filtered;
  }

  async isAvailable(): Promise<boolean> {
    return true;
  }

  /**
   * Add a log entry (for testing).
   */
  addLog(entry: LogEntry): void {
    this.logs.push(entry);
  }

  /**
   * Clear all logs.
   */
  clear(): void {
    this.logs = [];
  }
}

/**
 * File-based log source for reading from .devops/logs.
 */
export class FileLogSource implements LogSource {
  readonly name = 'file';
  private logPath: string;

  constructor(logPath: string = '.devops/logs') {
    this.logPath = logPath;
  }

  async getLogs(workflowId: string, options?: LogQueryOptions): Promise<LogEntry[]> {
    // Implementation would read from log files
    // For now, return empty as file reading requires fs operations
    logger.debug({ workflowId, logPath: this.logPath }, 'Reading logs from file');
    return [];
  }

  async isAvailable(): Promise<boolean> {
    // Would check if log directory exists
    return true;
  }
}

// Singleton instance
let aggregatorInstance: LogAggregator | null = null;

/**
 * Get the LogAggregator singleton.
 */
export function getLogAggregator(): LogAggregator {
  if (!aggregatorInstance) {
    aggregatorInstance = new LogAggregator();
  }
  return aggregatorInstance;
}

/**
 * Create a new LogAggregator (for testing).
 */
export function createLogAggregator(): LogAggregator {
  return new LogAggregator();
}
