/**
 * Builder Agent
 *
 * T094: Agent responsible for building and pushing Docker images.
 */

import type { AgentType } from '@devops/core';
import { BaseAgent, type TaskContext, type TaskResult, getLogger } from '@devops/core';
import { getDockerClient, DockerClient } from './docker-client.js';
import { getImageBuilder, ImageBuilder, type BuildConfig, type BuildOutput } from './image-builder.js';
import { RegistryClient, createRegistryClient } from './registry-client.js';
import { generateBuildReport, type BuildReportInputs } from './build-report.js';

const logger = getLogger().child({ component: 'BuilderAgent' });

/** Builder task types */
export type BuilderTaskType = 'build_image' | 'push_image' | 'tag_image';

/** Build image task inputs */
export interface BuildImageInputs {
  /** Dockerfile path */
  dockerfile?: string;
  /** Build context directory */
  context: string;
  /** Image name */
  imageName: string;
  /** Image tag */
  tag?: string;
  /** Additional tags */
  additionalTags?: string[];
  /** Registry URL */
  registry?: string;
  /** Build arguments */
  buildArgs?: Record<string, string>;
  /** Target stage */
  target?: string;
  /** Platform */
  platform?: string;
  /** Disable cache */
  noCache?: boolean;
  /** Pull base images */
  pull?: boolean;
  /** Push after build */
  push?: boolean;
  /** Registry credentials (for push) */
  credentials?: {
    username: string;
    password: string;
  };
}

/** Push image task inputs */
export interface PushImageInputs {
  /** Image name to push */
  imageName: string;
  /** Registry URL */
  registry: string;
  /** Tags to push */
  tags?: string[];
  /** Registry credentials */
  credentials?: {
    username: string;
    password: string;
  };
}

/** Tag image task inputs */
export interface TagImageInputs {
  /** Source image */
  sourceImage: string;
  /** Target image (with new tag) */
  targetImage: string;
}

/**
 * BuilderAgent - Handles Docker image builds and pushes.
 */
export class BuilderAgent extends BaseAgent {
  readonly type: AgentType = 'builder';

  private docker: DockerClient;
  private imageBuilder: ImageBuilder;
  private registryClients: Map<string, RegistryClient> = new Map();

  constructor() {
    super({
      taskTimeoutMs: 600000, // 10 minutes for builds
      maxConcurrency: 2,
    });

    this.docker = getDockerClient();
    this.imageBuilder = getImageBuilder();
  }

  /**
   * Initialize the builder agent.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Builder Agent');

    // Connect to Docker daemon
    const connected = await this.docker.connect();
    if (!connected) {
      throw new Error('Failed to connect to Docker daemon');
    }

    logger.info('Builder Agent initialized');
  }

  /**
   * Stop the builder agent.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Builder Agent');
    await this.docker.disconnect();
    this.registryClients.clear();
    logger.info('Builder Agent stopped');
  }

  /**
   * Execute a builder task.
   */
  protected async execute(context: TaskContext): Promise<TaskResult> {
    const taskType = context.inputs.taskType as BuilderTaskType;

    logger.debug({ taskId: context.taskId, taskType }, 'Executing builder task');

    switch (taskType) {
      case 'build_image':
        return this.buildImage(context.taskId, context.inputs as unknown as BuildImageInputs);

      case 'push_image':
        return this.pushImage(context.inputs as unknown as PushImageInputs);

      case 'tag_image':
        return this.tagImage(context.inputs as unknown as TagImageInputs);

      default:
        // Try to infer from inputs
        if ('context' in context.inputs && 'imageName' in context.inputs) {
          return this.buildImage(context.taskId, context.inputs as unknown as BuildImageInputs);
        }

        return {
          status: 'failure',
          outputs: {
            error: `Unknown builder task type: ${taskType}`,
          },
        };
    }
  }

  /**
   * Build a Docker image.
   */
  private async buildImage(taskId: string, inputs: BuildImageInputs): Promise<TaskResult> {
    const {
      dockerfile,
      context,
      imageName,
      tag,
      additionalTags,
      registry,
      buildArgs,
      target,
      platform,
      noCache,
      pull,
      push,
      credentials,
    } = inputs;

    logger.info({ imageName, context }, 'Building Docker image');

    try {
      // Build configuration
      const buildConfig: BuildConfig = {
        dockerfile,
        context,
        imageName,
        tag,
        additionalTags,
        registry,
        buildArgs,
        target,
        platform,
        noCache,
        pull,
      };

      let output: BuildOutput & { pushed?: boolean; pushDigest?: string };
      let pushSuccess = false;
      let pushDigest: string | undefined;

      if (push && registry) {
        // Build and push
        const result = await this.imageBuilder.buildAndPush(buildConfig, registry, credentials);
        output = result;
        pushSuccess = result.pushed;
        pushDigest = result.pushDigest;
      } else {
        // Build only
        output = await this.imageBuilder.build(buildConfig);
      }

      // Generate report inputs (sanitized - no secrets)
      const reportInputs: BuildReportInputs = {
        dockerfile,
        context,
        tags: [tag ?? 'latest', ...(additionalTags ?? [])],
        buildArgKeys: buildArgs ? Object.keys(buildArgs) : undefined,
        target,
        platform,
        registry,
      };

      // Generate report
      const report = generateBuildReport({
        taskId,
        inputs: reportInputs,
        output,
        pushAttempted: push ?? false,
        pushSuccess,
        pushDigest,
      });

      if (!output.success) {
        logger.warn({ imageName, error: output.error }, 'Build failed');
        return {
          status: 'failure',
          outputs: {
            imageName,
            error: output.error,
            buildLogs: output.buildLogs.slice(-20).join('\n'),
          },
          errors: [
            {
              code: 'BUILD_FAILED',
              message: output.error ?? 'Build failed',
              recoverable: false,
            },
          ],
        };
      }

      logger.info(
        { imageName: output.imageName, imageId: output.imageId?.slice(7, 19), pushed: pushSuccess },
        'Build completed'
      );

      return {
        status: pushSuccess || !push ? 'success' : 'partial',
        outputs: {
          imageName: output.imageName,
          fullImageNames: output.fullImageNames,
          imageId: output.imageId,
          imageDigest: output.imageDigest,
          imageSizeBytes: output.imageSizeBytes,
          layers: output.layers,
          cacheHits: output.cacheHits,
          pushed: pushSuccess,
          pushDigest,
        },
      };
    } catch (error) {
      logger.error({ imageName, error }, 'Build execution error');
      return {
        status: 'failure',
        outputs: {
          imageName,
          error: error instanceof Error ? error.message : 'Build failed',
        },
        errors: [
          {
            code: 'BUILD_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: false,
          },
        ],
      };
    }
  }

  /**
   * Push a Docker image to registry.
   */
  private async pushImage(inputs: PushImageInputs): Promise<TaskResult> {
    const { imageName, registry, tags, credentials } = inputs;

    logger.info({ imageName, registry }, 'Pushing Docker image');

    try {
      // Get or create registry client
      let client = this.registryClients.get(registry);
      if (!client) {
        client = createRegistryClient(registry);
        this.registryClients.set(registry, client);
      }

      // Authenticate if credentials provided
      if (credentials) {
        const authenticated = await client.authenticate(credentials);
        if (!authenticated) {
          return {
            status: 'failure',
            outputs: { error: 'Authentication failed' },
            errors: [
              {
                code: 'AUTH_FAILED',
                message: 'Registry authentication failed',
                recoverable: true,
              },
            ],
          };
        }
      }

      // Push image
      const tagsToProcess = tags ?? ['latest'];
      const pushedTags: string[] = [];
      const manifestDigests: Record<string, string> = {};

      for (const tag of tagsToProcess) {
        const fullName = `${registry}/${imageName.split(':')[0]}:${tag}`;
        const result = await this.docker.pushImage({ imageName: fullName });

        if (result.success) {
          pushedTags.push(fullName);
          if (result.imageDigest) {
            manifestDigests[tag] = result.imageDigest;
          }
        } else {
          logger.warn({ tag, error: result.error }, 'Failed to push tag');
        }
      }

      if (pushedTags.length === 0) {
        return {
          status: 'failure',
          outputs: { error: 'Failed to push any tags' },
          errors: [
            {
              code: 'PUSH_FAILED',
              message: 'All push attempts failed',
              recoverable: true,
            },
          ],
        };
      }

      logger.info({ pushedTags }, 'Push completed');

      return {
        status: pushedTags.length === tagsToProcess.length ? 'success' : 'partial',
        outputs: {
          pushedTags,
          manifestDigests,
        },
      };
    } catch (error) {
      logger.error({ imageName, error }, 'Push execution error');
      return {
        status: 'failure',
        outputs: { error: error instanceof Error ? error.message : 'Push failed' },
        errors: [
          {
            code: 'PUSH_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: true,
          },
        ],
      };
    }
  }

  /**
   * Tag a Docker image.
   */
  private async tagImage(inputs: TagImageInputs): Promise<TaskResult> {
    const { sourceImage, targetImage } = inputs;

    logger.info({ sourceImage, targetImage }, 'Tagging Docker image');

    try {
      const success = await this.docker.tagImage(sourceImage, targetImage);

      if (!success) {
        return {
          status: 'failure',
          outputs: { error: 'Failed to tag image' },
          errors: [
            {
              code: 'TAG_FAILED',
              message: 'Image tagging failed',
              recoverable: false,
            },
          ],
        };
      }

      logger.info({ targetImage }, 'Tag created');

      return {
        status: 'success',
        outputs: {
          sourceImage,
          targetImage,
        },
      };
    } catch (error) {
      logger.error({ sourceImage, targetImage, error }, 'Tag execution error');
      return {
        status: 'failure',
        outputs: { error: error instanceof Error ? error.message : 'Tag failed' },
        errors: [
          {
            code: 'TAG_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
            recoverable: false,
          },
        ],
      };
    }
  }

  /**
   * Get the Docker client.
   */
  getDockerClient(): DockerClient {
    return this.docker;
  }

  /**
   * Get the image builder.
   */
  getImageBuilder(): ImageBuilder {
    return this.imageBuilder;
  }
}

// Singleton instance
let builderInstance: BuilderAgent | null = null;

/**
 * Get the Builder Agent instance.
 */
export function getBuilderAgent(): BuilderAgent {
  if (!builderInstance) {
    builderInstance = new BuilderAgent();
  }
  return builderInstance;
}

/**
 * Create a new Builder Agent (for testing).
 */
export function createBuilderAgent(): BuilderAgent {
  return new BuilderAgent();
}
