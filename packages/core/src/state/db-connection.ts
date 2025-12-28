/**
 * Database Connection Pool
 *
 * T144: Connection pooling for database scaling path.
 * This module provides abstractions for when the system scales beyond file-based state.
 */

import { getLogger } from '../logging/logger.js';

const logger = getLogger().child({ component: 'DBConnection' });

/** Connection pool configuration */
export interface PoolConfig {
  /** Maximum number of connections in the pool */
  maxConnections: number;
  /** Minimum number of connections to maintain */
  minConnections: number;
  /** Maximum time to wait for a connection (ms) */
  acquireTimeout: number;
  /** Time before idle connection is closed (ms) */
  idleTimeout: number;
  /** Connection string or URI */
  connectionString: string;
  /** Database type */
  type: 'sqlite' | 'mongodb' | 'postgresql';
}

/** Connection pool statistics */
export interface PoolStats {
  /** Total connections in pool */
  total: number;
  /** Active/in-use connections */
  active: number;
  /** Idle connections */
  idle: number;
  /** Waiting requests */
  waiting: number;
  /** Total connections created */
  totalCreated: number;
  /** Total connections destroyed */
  totalDestroyed: number;
}

/** Abstract database connection */
export interface DatabaseConnection {
  /** Execute a query */
  query<T>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Execute a command (insert, update, delete) */
  execute(sql: string, params?: unknown[]): Promise<{ affectedRows: number }>;
  /** Begin a transaction */
  beginTransaction(): Promise<void>;
  /** Commit transaction */
  commit(): Promise<void>;
  /** Rollback transaction */
  rollback(): Promise<void>;
  /** Release connection back to pool */
  release(): void;
  /** Check if connection is healthy */
  isHealthy(): Promise<boolean>;
}

const DEFAULT_CONFIG: PoolConfig = {
  maxConnections: 10,
  minConnections: 2,
  acquireTimeout: 30000,
  idleTimeout: 60000,
  connectionString: ':memory:',
  type: 'sqlite',
};

/**
 * Connection Pool for database connections.
 * This is a placeholder implementation for the scaling path.
 * In production, you would use library-specific pools (pg-pool, mongoose, etc.).
 */
export class ConnectionPool {
  private config: PoolConfig;
  private connections: DatabaseConnection[] = [];
  private activeConnections: Set<DatabaseConnection> = new Set();
  private waitingQueue: Array<{
    resolve: (conn: DatabaseConnection) => void;
    reject: (err: Error) => void;
    timeout: NodeJS.Timeout;
  }> = [];
  private stats = {
    totalCreated: 0,
    totalDestroyed: 0,
  };
  private initialized = false;

  constructor(config?: Partial<PoolConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    logger.info({ config: this.config }, 'Connection pool created');
  }

  /**
   * Initialize the connection pool.
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    logger.info('Initializing connection pool');

    // Create minimum connections
    for (let i = 0; i < this.config.minConnections; i++) {
      const conn = await this.createConnection();
      this.connections.push(conn);
    }

    this.initialized = true;
    logger.info({ connections: this.connections.length }, 'Connection pool initialized');
  }

  /**
   * Create a new database connection.
   */
  private async createConnection(): Promise<DatabaseConnection> {
    this.stats.totalCreated++;

    // Placeholder implementation - in real world, use actual DB drivers
    const connection: DatabaseConnection = {
      query: async <T>(_sql: string, _params?: unknown[]): Promise<T[]> => {
        // Placeholder - actual implementation depends on DB type
        logger.debug({ type: this.config.type }, 'Query executed');
        return [];
      },
      execute: async (_sql: string, _params?: unknown[]): Promise<{ affectedRows: number }> => {
        logger.debug({ type: this.config.type }, 'Command executed');
        return { affectedRows: 0 };
      },
      beginTransaction: async (): Promise<void> => {
        logger.debug('Transaction started');
      },
      commit: async (): Promise<void> => {
        logger.debug('Transaction committed');
      },
      rollback: async (): Promise<void> => {
        logger.debug('Transaction rolled back');
      },
      release: (): void => {
        this.releaseConnection(connection);
      },
      isHealthy: async (): Promise<boolean> => {
        return true;
      },
    };

    return connection;
  }

  /**
   * Acquire a connection from the pool.
   */
  async acquire(): Promise<DatabaseConnection> {
    if (!this.initialized) {
      await this.initialize();
    }

    // Try to get an idle connection
    const idleConnection = this.connections.find(c => !this.activeConnections.has(c));
    if (idleConnection) {
      this.activeConnections.add(idleConnection);
      logger.debug({ active: this.activeConnections.size }, 'Connection acquired from pool');
      return idleConnection;
    }

    // Create new connection if under max
    if (this.connections.length < this.config.maxConnections) {
      const newConn = await this.createConnection();
      this.connections.push(newConn);
      this.activeConnections.add(newConn);
      logger.debug({ total: this.connections.length }, 'New connection created');
      return newConn;
    }

    // Wait for available connection
    return new Promise<DatabaseConnection>((resolve, reject) => {
      const timeout = setTimeout(() => {
        const idx = this.waitingQueue.findIndex(w => w.resolve === resolve);
        if (idx >= 0) {
          this.waitingQueue.splice(idx, 1);
        }
        reject(new Error('Connection acquire timeout'));
      }, this.config.acquireTimeout);

      this.waitingQueue.push({ resolve, reject, timeout });
      logger.debug({ waiting: this.waitingQueue.length }, 'Waiting for connection');
    });
  }

  /**
   * Release a connection back to the pool.
   */
  private releaseConnection(connection: DatabaseConnection): void {
    if (!this.activeConnections.has(connection)) {
      return;
    }

    this.activeConnections.delete(connection);

    // Give to waiting request if any
    if (this.waitingQueue.length > 0) {
      const waiting = this.waitingQueue.shift();
      if (waiting) {
        clearTimeout(waiting.timeout);
        this.activeConnections.add(connection);
        waiting.resolve(connection);
        logger.debug('Connection given to waiting request');
        return;
      }
    }

    logger.debug({ active: this.activeConnections.size }, 'Connection released to pool');
  }

  /**
   * Close all connections and shutdown the pool.
   */
  async shutdown(): Promise<void> {
    logger.info('Shutting down connection pool');

    // Reject all waiting requests
    for (const waiting of this.waitingQueue) {
      clearTimeout(waiting.timeout);
      waiting.reject(new Error('Pool is shutting down'));
    }
    this.waitingQueue = [];

    // Close all connections
    this.stats.totalDestroyed += this.connections.length;
    this.connections = [];
    this.activeConnections.clear();
    this.initialized = false;

    logger.info('Connection pool shutdown complete');
  }

  /**
   * Get pool statistics.
   */
  getStats(): PoolStats {
    return {
      total: this.connections.length,
      active: this.activeConnections.size,
      idle: this.connections.length - this.activeConnections.size,
      waiting: this.waitingQueue.length,
      totalCreated: this.stats.totalCreated,
      totalDestroyed: this.stats.totalDestroyed,
    };
  }

  /**
   * Execute a query with automatic connection management.
   */
  async withConnection<T>(
    fn: (conn: DatabaseConnection) => Promise<T>
  ): Promise<T> {
    const conn = await this.acquire();
    try {
      return await fn(conn);
    } finally {
      conn.release();
    }
  }

  /**
   * Execute a transaction with automatic connection management.
   */
  async withTransaction<T>(
    fn: (conn: DatabaseConnection) => Promise<T>
  ): Promise<T> {
    const conn = await this.acquire();
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (error) {
      await conn.rollback();
      throw error;
    } finally {
      conn.release();
    }
  }
}

/** Default connection pool instance */
let defaultPool: ConnectionPool | null = null;

/**
 * Get or create the default connection pool.
 */
export function getConnectionPool(config?: Partial<PoolConfig>): ConnectionPool {
  if (!defaultPool) {
    defaultPool = new ConnectionPool(config);
  }
  return defaultPool;
}

/**
 * Create a new connection pool with custom configuration.
 */
export function createConnectionPool(config: Partial<PoolConfig>): ConnectionPool {
  return new ConnectionPool(config);
}
