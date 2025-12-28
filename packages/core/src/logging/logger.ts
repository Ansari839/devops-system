/**
 * Pino Logger Configuration
 *
 * Configures structured logging with Pino for the DevOps system.
 * Outputs JSON logs suitable for ELK Stack ingestion.
 */

import pino, { type Logger, type LoggerOptions } from 'pino';

/** Log levels */
export type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error' | 'fatal';

/** Logger configuration options */
export interface LoggerConfig {
  /** Log level */
  level: LogLevel;
  /** Service name */
  service: string;
  /** Service version */
  version?: string;
  /** Environment */
  environment?: string;
  /** Enable pretty printing (for development) */
  pretty?: boolean;
}

/** Default logger configuration */
const DEFAULT_CONFIG: LoggerConfig = {
  level: (process.env.LOG_LEVEL as LogLevel) ?? 'info',
  service: 'devops-orchestrator',
  version: process.env.APP_VERSION ?? '1.0.0',
  environment: process.env.NODE_ENV ?? 'development',
  pretty: process.env.NODE_ENV !== 'production',
};

/**
 * Create a configured Pino logger.
 */
export function createLogger(config: Partial<LoggerConfig> = {}): Logger {
  const mergedConfig = { ...DEFAULT_CONFIG, ...config };

  const options: LoggerOptions = {
    level: mergedConfig.level,
    formatters: {
      level: (label) => ({ level: label }),
      bindings: () => ({}), // Remove pid and hostname from base
    },
    base: {
      service: mergedConfig.service,
      version: mergedConfig.version,
      environment: mergedConfig.environment,
    },
    timestamp: pino.stdTimeFunctions.isoTime,
    messageKey: 'message',
  };

  // Use pino-pretty for development
  if (mergedConfig.pretty) {
    return pino({
      ...options,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    });
  }

  return pino(options);
}

/** Root logger instance */
let rootLogger: Logger | null = null;

/**
 * Get the root logger instance.
 */
export function getLogger(): Logger {
  if (!rootLogger) {
    rootLogger = createLogger();
  }
  return rootLogger;
}

/**
 * Create a child logger with additional context.
 */
export function createChildLogger(
  context: Record<string, unknown>,
  parent?: Logger
): Logger {
  const logger = parent ?? getLogger();
  return logger.child(context);
}

/**
 * Create a logger for a specific workflow.
 */
export function createWorkflowLogger(workflowId: string, taskId?: string): Logger {
  const context: Record<string, unknown> = { workflowId };
  if (taskId) {
    context.taskId = taskId;
  }
  return createChildLogger(context);
}

/**
 * Create a logger for a specific agent.
 */
export function createAgentLogger(agentType: string, agentId: string): Logger {
  return createChildLogger({
    agent: agentType,
    agentId,
  });
}

/**
 * Set the root logger instance.
 * Useful for testing or custom configurations.
 */
export function setRootLogger(logger: Logger): void {
  rootLogger = logger;
}
