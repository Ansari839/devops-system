/**
 * Deployer Agent Package
 *
 * T109: Exports all deployer-related functionality.
 */

// Main agent
export {
  DeployerAgent,
  getDeployerAgent,
  createDeployerAgent,
  type DeployerTaskType,
  type KubectlApplyInputs,
  type KubectlDeleteInputs,
  type TerraformApplyInputs,
  type TerraformDestroyInputs,
  type RollbackInputs,
  type ScaleInputs,
  type DeployOutputs,
} from './deployer-agent.js';

// Kubernetes client
export {
  KubernetesClient,
  getKubernetesClient,
  createKubernetesClient,
  type ResourceKind,
  type ResourceApplyStatus,
  type ResourceMetadata,
  type K8sManifest,
  type ApplyResult,
  type RolloutStatus,
  type DeploymentRevision,
  type ApplyOptions,
  type ApplyOutput,
  type DeleteOptions,
  type ClusterInfo,
} from './kubernetes-client.js';

// Terraform client
export {
  TerraformClient,
  createTerraformClient,
  type TerraformAction,
  type TerraformPlanSummary,
  type TerraformResourceChange,
  type TerraformPlanOutput,
  type TerraformApplyOutput,
  type TerraformOutput,
  type TerraformStateResource,
  type TerraformInitOptions,
  type TerraformPlanOptions,
  type TerraformApplyOptions,
  type TerraformDestroyOptions,
} from './terraform-client.js';

// Rollback manager
export {
  RollbackManager,
  createRollbackManager,
  type RollbackTargetType,
  type RollbackStrategy,
  type RollbackStatus,
  type RollbackReason,
  type K8sRollbackConfig,
  type TerraformRollbackConfig,
  type RollbackRequest,
  type RollbackResult,
  type RollbackHistoryEntry,
} from './rollback-manager.js';

// Deployment monitor
export {
  DeploymentMonitor,
  createDeploymentMonitor,
  type HealthStatus,
  type HealthCheckResult,
  type DeploymentHealth,
  type MonitorConfig,
} from './deployment-monitor.js';
