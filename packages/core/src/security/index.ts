/**
 * Security Module
 */

export {
  SecretsScanner,
  scanForSecrets,
  hasSecrets,
  defaultScanner,
  type SecretPattern,
  type SecretFinding,
  type ScanResult,
} from './secrets-scanner.js';
