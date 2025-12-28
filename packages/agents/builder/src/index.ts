/**
 * Builder Agent Package
 *
 * T099: Exports all builder-related functionality.
 */

// Main agent
export {
  BuilderAgent,
  getBuilderAgent,
  createBuilderAgent,
  type BuilderTaskType,
  type BuildImageInputs,
  type PushImageInputs,
  type TagImageInputs,
} from './builder-agent.js';

// Docker client
export {
  DockerClient,
  getDockerClient,
  createDockerClient,
  type DockerBuildOptions,
  type DockerBuildResult,
  type DockerPushOptions,
  type DockerPushResult,
  type DockerImageInfo,
} from './docker-client.js';

// Image builder
export {
  ImageBuilder,
  getImageBuilder,
  createImageBuilder,
  type BuildConfig,
  type BuildOutput,
} from './image-builder.js';

// Registry client
export {
  RegistryClient,
  RegistryClientFactory,
  createRegistryClient,
  type RegistryAuth,
  type RegistryManifest,
  type TagList,
  type PushResult,
  type PullResult,
} from './registry-client.js';

// Build reports
export {
  generateBuildReport,
  generateSuccessReport,
  generateFailureReport,
  validateBuildReport,
  type BuildReportOutputs,
  type BuildReportInputs,
  type BuildReportOptions,
} from './build-report.js';
