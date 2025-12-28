/**
 * Image Builder
 *
 * T096: High-level interface for building Docker images.
 */

import { getLogger } from '@devops/core';
import {
  DockerClient,
  getDockerClient,
  type DockerBuildOptions,
  type DockerBuildResult,
} from './docker-client.js';

const logger = getLogger().child({ component: 'ImageBuilder' });

/** Build configuration */
export interface BuildConfig {
  /** Dockerfile path (relative to context) */
  dockerfile?: string;
  /** Build context directory */
  context: string;
  /** Image name (without registry) */
  imageName: string;
  /** Image tag */
  tag?: string;
  /** Additional tags */
  additionalTags?: string[];
  /** Registry URL (for tagging) */
  registry?: string;
  /** Build arguments */
  buildArgs?: Record<string, string>;
  /** Target stage for multi-stage builds */
  target?: string;
  /** Platform (linux/amd64, linux/arm64, etc.) */
  platform?: string;
  /** Disable build cache */
  noCache?: boolean;
  /** Pull latest base images */
  pull?: boolean;
  /** Labels to add */
  labels?: Record<string, string>;
}

/** Build result with all outputs */
export interface BuildOutput {
  success: boolean;
  /** Built image name with tag */
  imageName: string;
  /** Full image names (with registry if specified) */
  fullImageNames: string[];
  /** Image ID (sha256:...) */
  imageId?: string;
  /** Image digest (sha256:...) */
  imageDigest?: string;
  /** Image size in bytes */
  imageSizeBytes?: number;
  /** Number of layers */
  layers?: number;
  /** Cache hits during build */
  cacheHits?: number;
  /** Build logs */
  buildLogs: string[];
  /** Error if failed */
  error?: string;
  /** Build duration in milliseconds */
  durationMs: number;
}

/**
 * ImageBuilder - Orchestrates Docker image builds.
 */
export class ImageBuilder {
  private docker: DockerClient;
  private defaultRegistry?: string;
  private defaultLabels: Record<string, string>;

  constructor(docker?: DockerClient, config?: { defaultRegistry?: string; labels?: Record<string, string> }) {
    this.docker = docker ?? getDockerClient();
    this.defaultRegistry = config?.defaultRegistry;
    this.defaultLabels = config?.labels ?? {};
  }

  /**
   * Build a Docker image.
   */
  async build(config: BuildConfig): Promise<BuildOutput> {
    const startTime = Date.now();

    logger.info(
      { imageName: config.imageName, context: config.context },
      'Starting image build'
    );

    // Validate inputs
    const validation = this.validateConfig(config);
    if (!validation.valid) {
      return {
        success: false,
        imageName: config.imageName,
        fullImageNames: [],
        buildLogs: [],
        error: validation.error,
        durationMs: Date.now() - startTime,
      };
    }

    // Ensure Docker connection
    if (!this.docker.isConnected()) {
      const connected = await this.docker.connect();
      if (!connected) {
        return {
          success: false,
          imageName: config.imageName,
          fullImageNames: [],
          buildLogs: ['Failed to connect to Docker daemon'],
          error: 'Docker daemon not available',
          durationMs: Date.now() - startTime,
        };
      }
    }

    // Build all tags
    const tags = this.buildTagList(config);
    const fullImageNames = this.buildFullImageNames(config, tags);

    // Prepare build options
    const buildOptions: DockerBuildOptions = {
      dockerfile: config.dockerfile ?? 'Dockerfile',
      context: config.context,
      tags: fullImageNames,
      buildArgs: config.buildArgs,
      target: config.target,
      platform: config.platform,
      noCache: config.noCache,
      pull: config.pull,
      labels: {
        ...this.defaultLabels,
        ...config.labels,
        'build.timestamp': new Date().toISOString(),
      },
    };

    // Execute build
    const result = await this.docker.buildImage(buildOptions);

    logger.info(
      {
        success: result.success,
        imageName: config.imageName,
        imageId: result.imageId?.slice(7, 19),
        durationMs: result.durationMs,
      },
      'Image build completed'
    );

    return {
      success: result.success,
      imageName: `${config.imageName}:${config.tag ?? 'latest'}`,
      fullImageNames,
      imageId: result.imageId,
      imageDigest: result.imageDigest,
      imageSizeBytes: result.imageSizeBytes,
      layers: result.layers,
      cacheHits: result.cacheHits,
      buildLogs: result.buildLogs,
      error: result.error,
      durationMs: result.durationMs,
    };
  }

  /**
   * Build and push an image.
   */
  async buildAndPush(
    config: BuildConfig,
    registry: string,
    auth?: { username: string; password: string }
  ): Promise<BuildOutput & { pushed: boolean; pushDigest?: string }> {
    // First build the image
    const buildResult = await this.build({ ...config, registry });

    if (!buildResult.success) {
      return { ...buildResult, pushed: false };
    }

    // Push each full image name
    logger.info({ registry, imageName: config.imageName }, 'Pushing image');

    let pushDigest: string | undefined;
    for (const fullName of buildResult.fullImageNames) {
      const pushResult = await this.docker.pushImage({
        imageName: fullName,
        auth: auth ? { ...auth, serveraddress: registry } : undefined,
      });

      if (!pushResult.success) {
        return {
          ...buildResult,
          pushed: false,
          error: pushResult.error,
        };
      }

      pushDigest = pushResult.imageDigest;
    }

    return {
      ...buildResult,
      pushed: true,
      pushDigest,
    };
  }

  /**
   * Validate build configuration.
   */
  private validateConfig(config: BuildConfig): { valid: boolean; error?: string } {
    if (!config.context) {
      return { valid: false, error: 'Build context is required' };
    }

    if (!config.imageName) {
      return { valid: false, error: 'Image name is required' };
    }

    // Validate image name format
    const imageNamePattern = /^[a-z0-9][a-z0-9._/-]*$/i;
    if (!imageNamePattern.test(config.imageName)) {
      return { valid: false, error: 'Invalid image name format' };
    }

    // Validate tag format if provided
    if (config.tag) {
      const tagPattern = /^[a-z0-9][a-z0-9._-]*$/i;
      if (!tagPattern.test(config.tag)) {
        return { valid: false, error: 'Invalid tag format' };
      }
    }

    return { valid: true };
  }

  /**
   * Build list of tags.
   */
  private buildTagList(config: BuildConfig): string[] {
    const tags: string[] = [];

    // Primary tag
    tags.push(config.tag ?? 'latest');

    // Additional tags
    if (config.additionalTags) {
      tags.push(...config.additionalTags);
    }

    return tags;
  }

  /**
   * Build full image names with registry prefix.
   */
  private buildFullImageNames(config: BuildConfig, tags: string[]): string[] {
    const registry = config.registry ?? this.defaultRegistry;
    const prefix = registry ? `${registry}/` : '';

    return tags.map((tag) => `${prefix}${config.imageName}:${tag}`);
  }

  /**
   * Check if image exists locally.
   */
  async imageExists(imageName: string): Promise<boolean> {
    return this.docker.imageExists(imageName);
  }

  /**
   * Get image info.
   */
  async getImageInfo(imageName: string) {
    return this.docker.getImageInfo(imageName);
  }

  /**
   * Clean up old images.
   */
  async cleanup(): Promise<{ imagesDeleted: number; spaceReclaimed: number }> {
    return this.docker.pruneImages();
  }
}

// Singleton instance
let imageBuilderInstance: ImageBuilder | null = null;

/**
 * Get ImageBuilder singleton.
 */
export function getImageBuilder(): ImageBuilder {
  if (!imageBuilderInstance) {
    imageBuilderInstance = new ImageBuilder();
  }
  return imageBuilderInstance;
}

/**
 * Create a new ImageBuilder (for testing).
 */
export function createImageBuilder(
  docker?: DockerClient,
  config?: { defaultRegistry?: string; labels?: Record<string, string> }
): ImageBuilder {
  return new ImageBuilder(docker, config);
}
