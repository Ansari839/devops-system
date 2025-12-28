/**
 * HashiCorp Vault Client Wrapper
 *
 * Provides a simplified interface to HashiCorp Vault for secrets management.
 */

import vault from 'node-vault';
import { getLogger } from '../logging/logger.js';

/** Vault client options */
export interface VaultClientOptions {
  /** Vault server address */
  endpoint: string;
  /** Authentication token */
  token?: string;
  /** Vault namespace (for enterprise) */
  namespace?: string;
  /** Request timeout in milliseconds */
  requestTimeout?: number;
  /** Secret engine path prefix */
  secretPath?: string;
}

/** Secret data */
export interface SecretData {
  [key: string]: string | number | boolean;
}

/** Vault client wrapper */
export class VaultClient {
  private client: vault.client;
  private secretPath: string;
  private logger = getLogger().child({ component: 'VaultClient' });

  constructor(options: VaultClientOptions) {
    this.secretPath = options.secretPath ?? 'secret/data';

    this.client = vault({
      endpoint: options.endpoint,
      token: options.token,
      namespace: options.namespace,
      requestOptions: {
        timeout: options.requestTimeout ?? 5000,
      },
    });
  }

  /**
   * Read a secret from Vault.
   */
  async read(path: string): Promise<SecretData | null> {
    const fullPath = `${this.secretPath}/${path}`;

    try {
      const result = await this.client.read(fullPath);

      if (!result?.data?.data) {
        return null;
      }

      return result.data.data as SecretData;
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return null;
      }
      this.logger.error({ path, error }, 'Failed to read secret from Vault');
      throw error;
    }
  }

  /**
   * Read a specific key from a secret.
   */
  async readKey(path: string, key: string): Promise<string | null> {
    const data = await this.read(path);
    if (!data || !(key in data)) {
      return null;
    }
    return String(data[key]);
  }

  /**
   * Write a secret to Vault.
   */
  async write(path: string, data: SecretData): Promise<void> {
    const fullPath = `${this.secretPath}/${path}`;

    try {
      await this.client.write(fullPath, { data });
      this.logger.debug({ path }, 'Secret written to Vault');
    } catch (error) {
      this.logger.error({ path, error }, 'Failed to write secret to Vault');
      throw error;
    }
  }

  /**
   * Delete a secret from Vault.
   */
  async delete(path: string): Promise<void> {
    const fullPath = `${this.secretPath}/${path}`;

    try {
      await this.client.delete(fullPath);
      this.logger.debug({ path }, 'Secret deleted from Vault');
    } catch (error) {
      if (!this.isNotFoundError(error)) {
        this.logger.error({ path, error }, 'Failed to delete secret from Vault');
        throw error;
      }
    }
  }

  /**
   * List secrets at a path.
   */
  async list(path: string): Promise<string[]> {
    const fullPath = `${this.secretPath.replace('/data', '/metadata')}/${path}`;

    try {
      const result = await this.client.list(fullPath);
      return result?.data?.keys ?? [];
    } catch (error) {
      if (this.isNotFoundError(error)) {
        return [];
      }
      this.logger.error({ path, error }, 'Failed to list secrets from Vault');
      throw error;
    }
  }

  /**
   * Check if Vault is healthy.
   */
  async healthCheck(): Promise<boolean> {
    try {
      await this.client.health();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Check if error is a "not found" error.
   */
  private isNotFoundError(error: unknown): boolean {
    if (error instanceof Error) {
      return error.message.includes('404') || error.message.includes('not found');
    }
    return false;
  }
}

/**
 * Create a Vault client from environment variables.
 */
export function createVaultClient(): VaultClient | null {
  const endpoint = process.env.VAULT_ADDR;
  const token = process.env.VAULT_TOKEN;

  if (!endpoint) {
    return null;
  }

  return new VaultClient({
    endpoint,
    token,
    namespace: process.env.VAULT_NAMESPACE,
  });
}
