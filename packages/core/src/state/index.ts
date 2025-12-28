/**
 * State management module exports.
 */

export { atomicWrite, fileExists, ensureDir } from './atomic-write.js';
export { LockManager, type LockResult } from './lock-manager.js';
export {
  StateManager,
  getStateManager,
  type StateUpdateCallback,
} from './state-manager.js';
export {
  StateCache,
  getStateCache,
  createStateCache,
  type CacheStats,
  type CacheConfig,
} from './state-cache.js';
export {
  ConnectionPool,
  getConnectionPool,
  createConnectionPool,
  type PoolConfig,
  type PoolStats,
  type DatabaseConnection,
} from './db-connection.js';
