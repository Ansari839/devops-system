/**
 * Secrets management module exports.
 */

export { VaultClient, createVaultClient, type VaultClientOptions, type SecretData } from './vault-client.js';

export {
  AWSSecretsManagerProvider,
  createAWSSecretsManagerProvider,
  type AWSSecretsManagerConfig,
  type AWSSecretValue,
} from './aws-sm-provider.js';

export {
  SecretsManager,
  getSecretsManager,
  getSecret,
  getRequiredSecret,
  type SecretsProvider,
  type SecretsManagerConfig,
} from './secrets-manager.js';
