/**
 * State File Cache
 *
 * T143: Implements state file caching with invalidation for performance.
 */

import { readFile, stat } from 'fs/promises';
import { getLogger } from '../logging/logger.js';
import type { State } from '../types/state.js';

const logger = getLogger().child({ component: 'StateCache' });

/** Cache entry */
interface CacheEntry<T> {
  data: T;
  lastModified: number;
  cachedAt: number;
  hitCount: number;
}

/** Cache statistics */
export interface CacheStats {
  hits: number;
  misses: number;
  hitRate: number;
  entries: number;
  oldestEntry: number | null;
  newestEntry: number | null;
}

/** Cache configuration */
export interface CacheConfig {
  /** Maximum age of cache entry in milliseconds */
  maxAge: number;
  /** Maximum number of entries to cache */
  maxEntries: number;
  /** Check file modification time before using cache */
  checkMtime: boolean;
  /** Enable cache statistics tracking */
  enableStats: boolean;
}

const DEFAULT_CONFIG: CacheConfig = {
  maxAge: 5000, // 5 seconds
  maxEntries: 100,
  checkMtime: true,
  enableStats: true,
};

/**
 * Generic file cache with mtime-based invalidation.
 */
export class StateCache<T = State> {
  private cache: Map<string, CacheEntry<T>> = new Map();
  private config: CacheConfig;
  private stats = {
    hits: 0,
    misses: 0,
  };

  constructor(config?: Partial<CacheConfig>) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    logger.info({ config: this.config }, 'State cache initialized');
  }

  /**
   * Get file modification time.
   */
  private async getFileMtime(filePath: string): Promise<number> {
    try {
      const stats = await stat(filePath);
      return stats.mtimeMs;
    } catch {
      return 0;
    }
  }

  /**
   * Check if cache entry is valid.
   */
  private isValid(entry: CacheEntry<T>, currentMtime?: number): boolean {
    const now = Date.now();
    const age = now - entry.cachedAt;

    // Check max age
    if (age > this.config.maxAge) {
      return false;
    }

    // Check mtime if enabled
    if (this.config.checkMtime && currentMtime !== undefined) {
      if (currentMtime > entry.lastModified) {
        return false;
      }
    }

    return true;
  }

  /**
   * Get cached data or null if not cached/expired.
   */
  async get(filePath: string): Promise<T | null> {
    const entry = this.cache.get(filePath);

    if (!entry) {
      this.stats.misses++;
      return null;
    }

    // Check mtime if enabled
    let currentMtime: number | undefined;
    if (this.config.checkMtime) {
      currentMtime = await this.getFileMtime(filePath);
    }

    if (!this.isValid(entry, currentMtime)) {
      this.cache.delete(filePath);
      this.stats.misses++;
      return null;
    }

    entry.hitCount++;
    this.stats.hits++;
    logger.debug({ filePath, hitCount: entry.hitCount }, 'Cache hit');

    return entry.data;
  }

  /**
   * Set cached data.
   */
  async set(filePath: string, data: T): Promise<void> {
    // Enforce max entries limit
    if (this.cache.size >= this.config.maxEntries) {
      this.evictOldest();
    }

    const mtime = await this.getFileMtime(filePath);

    this.cache.set(filePath, {
      data,
      lastModified: mtime,
      cachedAt: Date.now(),
      hitCount: 0,
    });

    logger.debug({ filePath }, 'Cache entry set');
  }

  /**
   * Invalidate cache entry.
   */
  invalidate(filePath: string): void {
    const deleted = this.cache.delete(filePath);
    if (deleted) {
      logger.debug({ filePath }, 'Cache entry invalidated');
    }
  }

  /**
   * Invalidate all cache entries.
   */
  invalidateAll(): void {
    const size = this.cache.size;
    this.cache.clear();
    logger.info({ entriesCleared: size }, 'All cache entries invalidated');
  }

  /**
   * Evict the oldest cache entry.
   */
  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Infinity;

    for (const [key, entry] of this.cache.entries()) {
      if (entry.cachedAt < oldestTime) {
        oldestTime = entry.cachedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.cache.delete(oldestKey);
      logger.debug({ filePath: oldestKey }, 'Evicted oldest cache entry');
    }
  }

  /**
   * Get cache statistics.
   */
  getStats(): CacheStats {
    const total = this.stats.hits + this.stats.misses;
    const hitRate = total > 0 ? this.stats.hits / total : 0;

    let oldestEntry: number | null = null;
    let newestEntry: number | null = null;

    for (const entry of this.cache.values()) {
      if (oldestEntry === null || entry.cachedAt < oldestEntry) {
        oldestEntry = entry.cachedAt;
      }
      if (newestEntry === null || entry.cachedAt > newestEntry) {
        newestEntry = entry.cachedAt;
      }
    }

    return {
      hits: this.stats.hits,
      misses: this.stats.misses,
      hitRate,
      entries: this.cache.size,
      oldestEntry,
      newestEntry,
    };
  }

  /**
   * Reset statistics.
   */
  resetStats(): void {
    this.stats = { hits: 0, misses: 0 };
  }

  /**
   * Read file with caching.
   */
  async readWithCache(filePath: string, parse: (content: string) => T): Promise<T> {
    // Try cache first
    const cached = await this.get(filePath);
    if (cached !== null) {
      return cached;
    }

    // Read from file
    const content = await readFile(filePath, 'utf-8');
    const data = parse(content);

    // Cache the result
    await this.set(filePath, data);

    return data;
  }
}

/** Default state cache instance */
let defaultStateCache: StateCache | null = null;

/**
 * Get the default state cache instance.
 */
export function getStateCache(): StateCache {
  if (!defaultStateCache) {
    defaultStateCache = new StateCache();
  }
  return defaultStateCache;
}

/**
 * Create a new state cache with custom configuration.
 */
export function createStateCache(config?: Partial<CacheConfig>): StateCache {
  return new StateCache(config);
}
