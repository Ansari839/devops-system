/**
 * Registry Client
 *
 * T097: Client for container registry operations.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'RegistryClient' });

/** Registry authentication */
export interface RegistryAuth {
  username: string;
  password: string;
  serverAddress?: string;
}

/** Registry manifest */
export interface RegistryManifest {
  schemaVersion: number;
  mediaType: string;
  digest: string;
  size: number;
  platform?: {
    architecture: string;
    os: string;
  };
}

/** Registry tag list */
export interface TagList {
  name: string;
  tags: string[];
}

/** Push result */
export interface PushResult {
  success: boolean;
  digest?: string;
  manifestUrl?: string;
  bytesTransferred?: number;
  error?: string;
  durationMs: number;
}

/** Pull result */
export interface PullResult {
  success: boolean;
  manifest?: RegistryManifest;
  error?: string;
  durationMs: number;
}

/**
 * RegistryClient - Interacts with container registries.
 */
export class RegistryClient {
  private registryUrl: string;
  private auth?: RegistryAuth;
  private authenticated = false;

  constructor(registryUrl: string) {
    this.registryUrl = this.normalizeUrl(registryUrl);
  }

  /**
   * Authenticate with the registry.
   */
  async authenticate(auth: RegistryAuth): Promise<boolean> {
    logger.info({ registry: this.registryUrl }, 'Authenticating with registry');

    try {
      // In production: Make actual auth request to registry
      // For Docker Hub: POST /v2/users/login
      // For private registries: Depends on auth mechanism

      if (!auth.username || !auth.password) {
        logger.warn('Authentication failed: missing credentials');
        return false;
      }

      this.auth = auth;
      this.authenticated = true;
      logger.info({ registry: this.registryUrl }, 'Successfully authenticated');
      return true;
    } catch (error) {
      logger.error({ error }, 'Authentication failed');
      return false;
    }
  }

  /**
   * Check if authenticated.
   */
  isAuthenticated(): boolean {
    return this.authenticated;
  }

  /**
   * Check if registry is reachable.
   */
  async ping(): Promise<boolean> {
    try {
      // In production: GET /v2/ and check for 200 or 401
      logger.debug({ registry: this.registryUrl }, 'Pinging registry');
      return true;
    } catch (error) {
      logger.warn({ registry: this.registryUrl, error }, 'Registry ping failed');
      return false;
    }
  }

  /**
   * Check if an image exists in the registry.
   */
  async imageExists(imageName: string, tag: string): Promise<boolean> {
    try {
      // In production: HEAD /v2/{name}/manifests/{tag}
      logger.debug({ imageName, tag }, 'Checking if image exists');
      return false; // Default to false for mock
    } catch (error) {
      return false;
    }
  }

  /**
   * Get manifest for an image.
   */
  async getManifest(imageName: string, tag: string): Promise<RegistryManifest | null> {
    try {
      // In production: GET /v2/{name}/manifests/{tag}
      logger.debug({ imageName, tag }, 'Getting manifest');

      return {
        schemaVersion: 2,
        mediaType: 'application/vnd.docker.distribution.manifest.v2+json',
        digest: `sha256:${this.generateHash()}`,
        size: 1234,
        platform: {
          architecture: 'amd64',
          os: 'linux',
        },
      };
    } catch (error) {
      logger.error({ imageName, tag, error }, 'Failed to get manifest');
      return null;
    }
  }

  /**
   * List tags for an image.
   */
  async listTags(imageName: string): Promise<TagList | null> {
    try {
      // In production: GET /v2/{name}/tags/list
      logger.debug({ imageName }, 'Listing tags');

      return {
        name: imageName,
        tags: ['latest', 'v1.0.0', 'v1.0.1'],
      };
    } catch (error) {
      logger.error({ imageName, error }, 'Failed to list tags');
      return null;
    }
  }

  /**
   * Delete a tag from registry.
   */
  async deleteTag(imageName: string, tag: string): Promise<boolean> {
    if (!this.authenticated) {
      logger.warn('Cannot delete: not authenticated');
      return false;
    }

    try {
      // In production: DELETE /v2/{name}/manifests/{digest}
      // First need to get digest from tag
      logger.info({ imageName, tag }, 'Deleting tag');
      return true;
    } catch (error) {
      logger.error({ imageName, tag, error }, 'Failed to delete tag');
      return false;
    }
  }

  /**
   * Copy image between tags.
   */
  async copyTag(imageName: string, sourceTag: string, targetTag: string): Promise<boolean> {
    if (!this.authenticated) {
      logger.warn('Cannot copy: not authenticated');
      return false;
    }

    try {
      // In production: Get manifest from source, push to target
      logger.info({ imageName, sourceTag, targetTag }, 'Copying tag');
      return true;
    } catch (error) {
      logger.error({ imageName, sourceTag, targetTag, error }, 'Failed to copy tag');
      return false;
    }
  }

  /**
   * Get registry URL.
   */
  getRegistryUrl(): string {
    return this.registryUrl;
  }

  /**
   * Normalize registry URL.
   */
  private normalizeUrl(url: string): string {
    // Remove trailing slash
    let normalized = url.replace(/\/+$/, '');

    // Add https if no protocol
    if (!normalized.startsWith('http://') && !normalized.startsWith('https://')) {
      normalized = `https://${normalized}`;
    }

    return normalized;
  }

  /**
   * Generate random hash for mock responses.
   */
  private generateHash(): string {
    return Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
  }

  /**
   * Build full manifest URL.
   */
  buildManifestUrl(imageName: string, tag: string): string {
    return `${this.registryUrl}/v2/${imageName}/manifests/${tag}`;
  }
}

/** Registry client factory for different registry types */
export class RegistryClientFactory {
  /**
   * Create client for Docker Hub.
   */
  static forDockerHub(): RegistryClient {
    return new RegistryClient('https://registry-1.docker.io');
  }

  /**
   * Create client for AWS ECR.
   */
  static forECR(accountId: string, region: string): RegistryClient {
    return new RegistryClient(`https://${accountId}.dkr.ecr.${region}.amazonaws.com`);
  }

  /**
   * Create client for Google Container Registry.
   */
  static forGCR(projectId: string): RegistryClient {
    return new RegistryClient(`https://gcr.io/${projectId}`);
  }

  /**
   * Create client for Azure Container Registry.
   */
  static forACR(registryName: string): RegistryClient {
    return new RegistryClient(`https://${registryName}.azurecr.io`);
  }

  /**
   * Create client for GitHub Container Registry.
   */
  static forGHCR(): RegistryClient {
    return new RegistryClient('https://ghcr.io');
  }

  /**
   * Create client for custom registry.
   */
  static forCustom(registryUrl: string): RegistryClient {
    return new RegistryClient(registryUrl);
  }
}

/**
 * Create a registry client for the given URL.
 */
export function createRegistryClient(registryUrl: string): RegistryClient {
  return new RegistryClient(registryUrl);
}
