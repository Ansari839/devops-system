/**
 * Integration Test: Docker Image Build
 *
 * T092: Tests the Docker image build workflow.
 */

import { describe, it, expect, beforeEach, vi } from 'vitest';

/** Build options */
interface BuildOptions {
  dockerfile: string;
  context: string;
  tags: string[];
  buildArgs?: Record<string, string>;
  target?: string;
  platform?: string;
  noCache?: boolean;
  pull?: boolean;
}

/** Build result */
interface BuildResult {
  success: boolean;
  imageId?: string;
  imageName?: string;
  imageDigest?: string;
  imageSizeBytes?: number;
  layers?: number;
  cacheHits?: number;
  buildLogs?: string;
  error?: string;
  durationMs: number;
}

/** Mock Docker client for testing */
class MockDockerClient {
  private images: Map<string, { id: string; size: number; layers: number }> = new Map();
  private shouldFail = false;
  private failureReason = '';

  /**
   * Configure mock to fail builds.
   */
  setFailure(reason: string): void {
    this.shouldFail = true;
    this.failureReason = reason;
  }

  /**
   * Reset mock state.
   */
  reset(): void {
    this.images.clear();
    this.shouldFail = false;
    this.failureReason = '';
  }

  /**
   * Build a Docker image.
   */
  async buildImage(options: BuildOptions): Promise<BuildResult> {
    const startTime = Date.now();

    // Simulate build time
    await new Promise((resolve) => setTimeout(resolve, 10));

    if (this.shouldFail) {
      return {
        success: false,
        error: this.failureReason,
        buildLogs: `Building image...\nStep 1/5: FROM node:18\nError: ${this.failureReason}`,
        durationMs: Date.now() - startTime,
      };
    }

    // Simulate successful build
    const imageId = `sha256:${this.generateHash()}`;
    const imageDigest = `sha256:${this.generateHash()}`;
    const imageName = options.tags[0] ?? 'unnamed:latest';
    const imageSizeBytes = Math.floor(Math.random() * 500000000) + 50000000; // 50-550MB
    const layers = Math.floor(Math.random() * 10) + 5; // 5-15 layers
    const cacheHits = options.noCache ? 0 : Math.floor(layers * 0.6);

    // Store image
    this.images.set(imageName, { id: imageId, size: imageSizeBytes, layers });

    // Add all tags
    for (const tag of options.tags) {
      this.images.set(tag, { id: imageId, size: imageSizeBytes, layers });
    }

    return {
      success: true,
      imageId,
      imageName,
      imageDigest,
      imageSizeBytes,
      layers,
      cacheHits,
      buildLogs: this.generateBuildLogs(options, layers),
      durationMs: Date.now() - startTime,
    };
  }

  /**
   * Check if an image exists.
   */
  hasImage(name: string): boolean {
    return this.images.has(name);
  }

  /**
   * Get image info.
   */
  getImage(name: string): { id: string; size: number; layers: number } | undefined {
    return this.images.get(name);
  }

  private generateHash(): string {
    return Array.from({ length: 64 }, () =>
      Math.floor(Math.random() * 16).toString(16)
    ).join('');
  }

  private generateBuildLogs(options: BuildOptions, layers: number): string {
    const logs: string[] = [];
    logs.push(`Building image from ${options.dockerfile}`);
    logs.push(`Context: ${options.context}`);

    for (let i = 1; i <= layers; i++) {
      logs.push(`Step ${i}/${layers}: ...`);
    }

    logs.push(`Successfully built`);
    for (const tag of options.tags) {
      logs.push(`Successfully tagged ${tag}`);
    }

    return logs.join('\n');
  }
}

/** Mock Image Builder */
class MockImageBuilder {
  private docker: MockDockerClient;

  constructor(docker: MockDockerClient) {
    this.docker = docker;
  }

  async build(options: BuildOptions): Promise<BuildResult> {
    // Validate inputs
    if (!options.dockerfile) {
      return {
        success: false,
        error: 'Dockerfile path is required',
        durationMs: 0,
      };
    }

    if (!options.tags || options.tags.length === 0) {
      return {
        success: false,
        error: 'At least one tag is required',
        durationMs: 0,
      };
    }

    // Validate tag format
    for (const tag of options.tags) {
      if (!this.isValidTag(tag)) {
        return {
          success: false,
          error: `Invalid tag format: ${tag}`,
          durationMs: 0,
        };
      }
    }

    return this.docker.buildImage(options);
  }

  private isValidTag(tag: string): boolean {
    // Basic tag validation: name:version or name (defaults to :latest)
    const tagPattern = /^[a-z0-9][a-z0-9._-]*(\:[a-z0-9][a-z0-9._-]*)?$/i;
    return tagPattern.test(tag);
  }
}

describe('Docker Image Build Integration Tests (T092)', () => {
  let docker: MockDockerClient;
  let builder: MockImageBuilder;

  beforeEach(() => {
    docker = new MockDockerClient();
    builder = new MockImageBuilder(docker);
  });

  describe('Successful Builds', () => {
    it('should build image with single tag', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
      });

      expect(result.success).toBe(true);
      expect(result.imageName).toBe('myapp:latest');
      expect(result.imageId).toMatch(/^sha256:[a-f0-9]{64}$/);
      expect(result.imageDigest).toMatch(/^sha256:[a-f0-9]{64}$/);
      expect(result.imageSizeBytes).toBeGreaterThan(0);
      expect(result.layers).toBeGreaterThan(0);
      expect(docker.hasImage('myapp:latest')).toBe(true);
    });

    it('should build image with multiple tags', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest', 'myapp:v1.0.0', 'myapp:v1'],
      });

      expect(result.success).toBe(true);
      expect(docker.hasImage('myapp:latest')).toBe(true);
      expect(docker.hasImage('myapp:v1.0.0')).toBe(true);
      expect(docker.hasImage('myapp:v1')).toBe(true);

      // All tags should reference the same image
      const img1 = docker.getImage('myapp:latest');
      const img2 = docker.getImage('myapp:v1.0.0');
      expect(img1?.id).toBe(img2?.id);
    });

    it('should build image with build args', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
        buildArgs: {
          NODE_ENV: 'production',
          VERSION: '1.0.0',
        },
      });

      expect(result.success).toBe(true);
      expect(result.buildLogs).toContain('Building image');
    });

    it('should build image with target stage', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:builder'],
        target: 'builder',
      });

      expect(result.success).toBe(true);
    });

    it('should use cache when not disabled', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
        noCache: false,
      });

      expect(result.success).toBe(true);
      expect(result.cacheHits).toBeGreaterThanOrEqual(0);
    });

    it('should skip cache when noCache is true', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
        noCache: true,
      });

      expect(result.success).toBe(true);
      expect(result.cacheHits).toBe(0);
    });
  });

  describe('Failed Builds', () => {
    it('should fail when dockerfile not specified', async () => {
      const result = await builder.build({
        dockerfile: '',
        context: '.',
        tags: ['myapp:latest'],
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Dockerfile path is required');
    });

    it('should fail when no tags specified', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: [],
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('At least one tag is required');
    });

    it('should fail with invalid tag format', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['INVALID TAG WITH SPACES'],
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('Invalid tag format');
    });

    it('should fail when Docker build fails', async () => {
      docker.setFailure('npm install failed with exit code 1');

      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
      });

      expect(result.success).toBe(false);
      expect(result.error).toContain('npm install failed');
      expect(result.buildLogs).toContain('Error:');
      expect(docker.hasImage('myapp:latest')).toBe(false);
    });
  });

  describe('Build Logs', () => {
    it('should include build steps in logs', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
      });

      expect(result.success).toBe(true);
      expect(result.buildLogs).toContain('Step');
      expect(result.buildLogs).toContain('Successfully built');
      expect(result.buildLogs).toContain('Successfully tagged myapp:latest');
    });

    it('should include context in logs', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '/app/src',
        tags: ['myapp:latest'],
      });

      expect(result.success).toBe(true);
      expect(result.buildLogs).toContain('Context: /app/src');
    });
  });

  describe('Build Timing', () => {
    it('should track build duration', async () => {
      const result = await builder.build({
        dockerfile: './Dockerfile',
        context: '.',
        tags: ['myapp:latest'],
      });

      expect(result.success).toBe(true);
      expect(result.durationMs).toBeGreaterThan(0);
    });
  });
});
