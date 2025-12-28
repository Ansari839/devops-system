/**
 * Secrets Scanner
 *
 * T142: Implements secrets scanning for workflow definitions and configurations.
 */

import { getLogger } from '../logging/logger.js';

const logger = getLogger().child({ component: 'SecretsScanner' });

/** Secret pattern definition */
export interface SecretPattern {
  /** Pattern name for identification */
  name: string;
  /** Regular expression to match the secret */
  pattern: RegExp;
  /** Severity level */
  severity: 'critical' | 'high' | 'medium' | 'low';
  /** Description of the secret type */
  description: string;
}

/** Scan result for a single finding */
export interface SecretFinding {
  /** Pattern name that matched */
  patternName: string;
  /** Severity level */
  severity: 'critical' | 'high' | 'medium' | 'low';
  /** Line number where found (if applicable) */
  line?: number;
  /** Column position (if applicable) */
  column?: number;
  /** Context around the finding (redacted) */
  context: string;
  /** File path (if scanning files) */
  filePath?: string;
  /** Recommendation for remediation */
  recommendation: string;
}

/** Overall scan result */
export interface ScanResult {
  /** Whether secrets were found */
  hasSecrets: boolean;
  /** Total number of findings */
  totalFindings: number;
  /** Findings grouped by severity */
  bySeverity: {
    critical: number;
    high: number;
    medium: number;
    low: number;
  };
  /** All findings */
  findings: SecretFinding[];
  /** Scan timestamp */
  scannedAt: string;
}

/** Default secret patterns to scan for */
const DEFAULT_PATTERNS: SecretPattern[] = [
  // AWS
  {
    name: 'AWS Access Key ID',
    pattern: /(?:A3T[A-Z0-9]|AKIA|AGPA|AIDA|AROA|AIPA|ANPA|ANVA|ASIA)[A-Z0-9]{16}/g,
    severity: 'critical',
    description: 'AWS Access Key ID detected',
  },
  {
    name: 'AWS Secret Access Key',
    pattern: /(?:aws_secret_access_key|aws_secret_key)['":\s]*[A-Za-z0-9/+=]{40}/gi,
    severity: 'critical',
    description: 'AWS Secret Access Key detected',
  },
  // Generic API keys
  {
    name: 'Generic API Key',
    pattern: /(?:api[_-]?key|apikey)['":\s]*[=:]["']?[A-Za-z0-9_\-]{20,}["']?/gi,
    severity: 'high',
    description: 'Generic API key pattern detected',
  },
  {
    name: 'Generic Secret',
    pattern: /(?:secret|password|passwd|pwd)['":\s]*[=:]["']?[A-Za-z0-9_\-!@#$%^&*]{8,}["']?/gi,
    severity: 'high',
    description: 'Generic secret or password pattern detected',
  },
  // GitHub
  {
    name: 'GitHub Token',
    pattern: /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}/g,
    severity: 'critical',
    description: 'GitHub personal access token detected',
  },
  // Private keys
  {
    name: 'Private Key',
    pattern: /-----BEGIN (?:RSA |DSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/g,
    severity: 'critical',
    description: 'Private key header detected',
  },
  // Database connection strings
  {
    name: 'Database Connection String',
    pattern: /(?:mongodb|postgres|mysql|redis):\/\/[^\s'"]+:[^\s'"]+@/gi,
    severity: 'critical',
    description: 'Database connection string with credentials detected',
  },
  // JWT
  {
    name: 'JWT Token',
    pattern: /eyJ[A-Za-z0-9_-]*\.eyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]*/g,
    severity: 'high',
    description: 'JWT token detected',
  },
  // Slack
  {
    name: 'Slack Token',
    pattern: /xox[baprs]-[0-9]{10,}-[0-9]{10,}-[A-Za-z0-9]{24}/g,
    severity: 'high',
    description: 'Slack token detected',
  },
  {
    name: 'Slack Webhook',
    pattern: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]+/g,
    severity: 'medium',
    description: 'Slack webhook URL detected',
  },
  // Google
  {
    name: 'Google API Key',
    pattern: /AIza[0-9A-Za-z_-]{35}/g,
    severity: 'high',
    description: 'Google API key detected',
  },
  // Hardcoded passwords
  {
    name: 'Hardcoded Password',
    pattern: /(?:password|passwd|pwd)\s*[=:]\s*["'][^"']{4,}["']/gi,
    severity: 'high',
    description: 'Hardcoded password detected',
  },
  // Environment variable exposure
  {
    name: 'Environment Variable Value',
    pattern: /(?:DATABASE_URL|DB_PASSWORD|API_SECRET|JWT_SECRET|ENCRYPTION_KEY)[=:]["']?[^\s"']+["']?/gi,
    severity: 'high',
    description: 'Sensitive environment variable value detected',
  },
  // IP addresses (for checking against hardcoded IPs)
  {
    name: 'Hardcoded IP with Port',
    pattern: /\b(?:\d{1,3}\.){3}\d{1,3}:\d{4,5}\b/g,
    severity: 'low',
    description: 'Hardcoded IP address with port detected',
  },
];

/**
 * Secrets Scanner class for scanning content for secrets.
 */
export class SecretsScanner {
  private patterns: SecretPattern[];

  constructor(customPatterns?: SecretPattern[]) {
    this.patterns = customPatterns ?? DEFAULT_PATTERNS;
  }

  /**
   * Add a custom pattern.
   */
  addPattern(pattern: SecretPattern): void {
    this.patterns.push(pattern);
  }

  /**
   * Redact sensitive content in context.
   */
  private redactContext(content: string, matchStart: number, matchLength: number): string {
    const contextRadius = 20;
    const start = Math.max(0, matchStart - contextRadius);
    const end = Math.min(content.length, matchStart + matchLength + contextRadius);

    let context = content.slice(start, end);

    // Redact the actual match
    const matchInContext = context.slice(
      Math.max(0, contextRadius - (matchStart - start)),
      Math.min(context.length, contextRadius - (matchStart - start) + matchLength)
    );

    if (matchInContext.length > 8) {
      const redacted = matchInContext.slice(0, 4) + '****' + matchInContext.slice(-4);
      context = context.replace(matchInContext, redacted);
    }

    return context.replace(/\n/g, '\\n');
  }

  /**
   * Get line number from position in content.
   */
  private getLineNumber(content: string, position: number): { line: number; column: number } {
    const lines = content.slice(0, position).split('\n');
    return {
      line: lines.length,
      column: lines[lines.length - 1].length + 1,
    };
  }

  /**
   * Get recommendation for a pattern.
   */
  private getRecommendation(patternName: string): string {
    const recommendations: Record<string, string> = {
      'AWS Access Key ID': 'Use IAM roles or AWS Secrets Manager instead of hardcoded credentials',
      'AWS Secret Access Key': 'Use IAM roles or AWS Secrets Manager instead of hardcoded credentials',
      'Generic API Key': 'Store API keys in a secrets manager (Vault, AWS SM, etc.)',
      'Generic Secret': 'Use environment variables or a secrets manager',
      'GitHub Token': 'Use GitHub Apps or store tokens in a secrets manager',
      'Private Key': 'Store private keys in a secrets manager or secure key store',
      'Database Connection String': 'Use environment variables and secrets manager for credentials',
      'JWT Token': 'Do not hardcode JWT tokens; they should be generated at runtime',
      'Slack Token': 'Store Slack tokens in a secrets manager',
      'Slack Webhook': 'Store webhook URLs in environment variables',
      'Google API Key': 'Use service accounts or store keys in a secrets manager',
      'Hardcoded Password': 'Never hardcode passwords; use a secrets manager',
      'Environment Variable Value': 'Keep sensitive values in environment files that are not committed',
      'Hardcoded IP with Port': 'Use configuration files or service discovery instead of hardcoded IPs',
    };

    return recommendations[patternName] ?? 'Remove or secure this sensitive information';
  }

  /**
   * Scan content for secrets.
   */
  scan(content: string, filePath?: string): ScanResult {
    const findings: SecretFinding[] = [];

    for (const pattern of this.patterns) {
      // Reset regex lastIndex
      pattern.pattern.lastIndex = 0;

      let match;
      while ((match = pattern.pattern.exec(content)) !== null) {
        const { line, column } = this.getLineNumber(content, match.index);
        const context = this.redactContext(content, match.index, match[0].length);

        findings.push({
          patternName: pattern.name,
          severity: pattern.severity,
          line,
          column,
          context,
          filePath,
          recommendation: this.getRecommendation(pattern.name),
        });

        logger.warn(
          {
            patternName: pattern.name,
            severity: pattern.severity,
            line,
            filePath,
          },
          'Secret detected in content'
        );
      }
    }

    // Count by severity
    const bySeverity = {
      critical: findings.filter(f => f.severity === 'critical').length,
      high: findings.filter(f => f.severity === 'high').length,
      medium: findings.filter(f => f.severity === 'medium').length,
      low: findings.filter(f => f.severity === 'low').length,
    };

    return {
      hasSecrets: findings.length > 0,
      totalFindings: findings.length,
      bySeverity,
      findings,
      scannedAt: new Date().toISOString(),
    };
  }

  /**
   * Scan a workflow definition for secrets.
   */
  scanWorkflowDefinition(definition: Record<string, unknown>): ScanResult {
    // Convert to JSON string for scanning
    const content = JSON.stringify(definition, null, 2);
    return this.scan(content, 'workflow-definition');
  }

  /**
   * Quick check if content has any secrets (returns immediately on first find).
   */
  hasSecrets(content: string): boolean {
    for (const pattern of this.patterns) {
      pattern.pattern.lastIndex = 0;
      if (pattern.pattern.test(content)) {
        return true;
      }
    }
    return false;
  }
}

/** Default scanner instance */
export const defaultScanner = new SecretsScanner();

/**
 * Scan content for secrets using the default scanner.
 */
export function scanForSecrets(content: string, filePath?: string): ScanResult {
  return defaultScanner.scan(content, filePath);
}

/**
 * Quick check for secrets using the default scanner.
 */
export function hasSecrets(content: string): boolean {
  return defaultScanner.hasSecrets(content);
}
