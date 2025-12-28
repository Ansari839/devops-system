/**
 * Secrets Manager Interface
 *
 * Provides a unified interface for secrets management with multiple provider support.
 */

import { VaultClient, createVaultClient } from './vault-client.js';
import {
  AWSSecretsManagerProvider,
  createAWSSecretsManagerProvider,
} from './aws-sm-provider.js';
import { getLogger } from '../logging/logger.js';

/** Supported secrets providers */
export type SecretsProvider = 'vault' | 'aws' | 'env';

/** Secrets manager configuration */
export interface SecretsManagerConfig {
  /** Primary provider to use */
  provider: SecretsProvider;
  /** Fallback to environment variables */
  fallbackToEnv?: boolean;
  /** Cache TTL in milliseconds */
  cacheTtlMs?: number;
}

/** Default configuration */
const DEFAULT_CONFIG: SecretsManagerConfig = {
  provider: 'env',
  fallbackToEnv: true,
  cacheTtlMs: 300000, // 5 minutes
};

/**
 * Unified secrets manager with provider abstraction.
 */
export class SecretsManager {
  private config: SecretsManagerConfig;
  private vaultClient: VaultClient | null = null;
  private awsProvider: AWSSecretsManagerProvider | null = null;
  private cache: Map<string, { value: string; expiresAt: number }> = new Map();
  private logger = getLogger().child({ component: 'SecretsManager' });

  constructor(config: Partial<SecretsManagerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.initializeProviders();
  }

  /**
   * Initialize available providers.
   */
  private initializeProviders(): void {
    switch (this.config.provider) {
      case 'vault':
        this.vaultClient = createVaultClient();
        if (!this.vaultClient) {
          this.logger.warn('Vault client not configured, falling back to env');
        }
        break;
      case 'aws':
        this.awsProvider = createAWSSecretsManagerProvider();
        if (!this.awsProvider) {
          this.logger.warn('AWS Secrets Manager not configured, falling back to env');
        }
        break;
      case 'env':
        // Environment variables are always available
        break;
    }
  }

  /**
   * Get a secret value.
   */
  async get(key: string): Promise<string | null> {
    // Check cache first
    const cached = this.cache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.value;
    }

    let value: string | null = null;

    // Try primary provider
    switch (this.config.provider) {
      case 'vault':
        if (this.vaultClient) {
          value = await this.vaultClient.readKey(key, 'value');
        }
        break;
      case 'aws':
        if (this.awsProvider) {
          value = await this.awsProvider.getSecret(key);
        }
        break;
      case 'env':
        value = this.getFromEnv(key);
        break;
    }

    // Fallback to environment variables
    if (value === null && this.config.fallbackToEnv) {
      value = this.getFromEnv(key);
    }

    // Cache the value
    if (value !== null) {
      this.cache.set(key, {
        value,
        expiresAt: Date.now() + (this.config.cacheTtlMs ?? 300000),
      });
    }

    return value;
  }

  /**
   * Get a secret value, throwing if not found.
   */
  async getRequired(key: string): Promise<string> {
    const value = await this.get(key);
    if (value === null) {
      throw new Error(`Required secret not found: ${key}`);
    }
    return value;
  }

  /**
   * Get a secret as JSON.
   */
  async getJson<T = Record<string, unknown>>(key: string): Promise<T | null> {
    const value = await this.get(key);
    if (!value) return null;

    try {
      return JSON.parse(value) as T;
    } catch {
      this.logger.warn({ key }, 'Secret value is not valid JSON');
      return null;
    }
  }

  /**
   * Check if a secret exists.
   */
  async has(key: string): Promise<boolean> {
    const value = await this.get(key);
    return value !== null;
  }

  /**
   * Get a secret from environment variables.
   */
  private getFromEnv(key: string): string | null {
    // Try exact key
    if (process.env[key]) {
      return process.env[key]!;
    }

    // Try uppercase with underscores
    const envKey = key.toUpperCase().replace(/[./-]/g, '_');
    return process.env[envKey] ?? null;
  }

  /**
   * Clear the cache.
   */
  clearCache(): void {
    this.cache.clear();
  }

  /**
   * Get the active provider.
   */
  getProvider(): SecretsProvider {
    return this.config.provider;
  }

  /**
   * Check health of the secrets provider.
   */
  async healthCheck(): Promise<boolean> {
    switch (this.config.provider) {
      case 'vault':
        if (this.vaultClient) {
          return this.vaultClient.healthCheck();
        }
        return false;
      case 'aws':
        // AWS SDK doesn't have a simple health check
        return this.awsProvider !== null;
      case 'env':
        return true;
    }
  }
}

// Singleton instance
let defaultSecretsManager: SecretsManager | null = null;

/**
 * Get the default secrets manager instance.
 */
export function getSecretsManager(config?: Partial<SecretsManagerConfig>): SecretsManager {
  if (!defaultSecretsManager || config) {
    defaultSecretsManager = new SecretsManager(config);
  }
  return defaultSecretsManager;
}

/**
 * Get a secret using the default secrets manager.
 */
export async function getSecret(key: string): Promise<string | null> {
  return getSecretsManager().get(key);
}

/**
 * Get a required secret using the default secrets manager.
 */
export async function getRequiredSecret(key: string): Promise<string> {
  return getSecretsManager().getRequired(key);
}
