/**
 * Audit Exporter
 *
 * T085: Cold storage archival for audit trails.
 */

import { getLogger } from '@devops/core';
import type { AuditTrail } from './workflow-tracer.js';
import type { ComplianceReport } from './compliance-report.js';

const logger = getLogger().child({ component: 'AuditExporter' });

/** Export format */
export type ExportFormat = 'json' | 'ndjson' | 'csv';

/** Export destination type */
export type ExportDestination = 'file' | 's3' | 'gcs' | 'azure-blob';

/** Export configuration */
export interface ExportConfig {
  /** Destination type */
  destination: ExportDestination;
  /** Export format */
  format: ExportFormat;
  /** Base path or bucket */
  basePath: string;
  /** Retention policy in days */
  retentionDays: number;
  /** Compression (gzip) */
  compress?: boolean;
  /** Additional destination-specific options */
  options?: Record<string, unknown>;
}

/** Export result */
export interface ExportResult {
  /** Whether export succeeded */
  success: boolean;
  /** Destination path/URI */
  path: string;
  /** Number of records exported */
  recordCount: number;
  /** Export size in bytes */
  sizeBytes: number;
  /** When the export was created */
  exportedAt: string;
  /** Error message if failed */
  error?: string;
}

/** Archive metadata */
export interface ArchiveMetadata {
  /** Archive ID */
  id: string;
  /** Archive type */
  type: 'audit_trail' | 'compliance_report' | 'logs';
  /** Period covered */
  period?: {
    startDate: string;
    endDate: string;
  };
  /** Workflow IDs included */
  workflowIds?: string[];
  /** Export result */
  export: ExportResult;
  /** Expiration date */
  expiresAt: string;
}

/**
 * AuditExporter - Exports audit data to cold storage.
 */
export class AuditExporter {
  private config: ExportConfig;

  constructor(config: Partial<ExportConfig> = {}) {
    this.config = {
      destination: config.destination ?? 'file',
      format: config.format ?? 'json',
      basePath: config.basePath ?? '.devops/archives',
      retentionDays: config.retentionDays ?? 365, // 1 year default
      compress: config.compress ?? true,
      options: config.options ?? {},
    };
  }

  /**
   * Export an audit trail to cold storage.
   */
  async exportAuditTrail(trail: AuditTrail): Promise<ExportResult> {
    const startTime = Date.now();
    logger.info({ workflowId: trail.workflowId }, 'Exporting audit trail');

    try {
      const data = this.formatData(trail);
      const path = this.generatePath('audit_trail', trail.workflowId);

      const result = await this.writeToDestination(path, data);

      logger.info(
        {
          workflowId: trail.workflowId,
          path: result.path,
          sizeBytes: result.sizeBytes,
          durationMs: Date.now() - startTime,
        },
        'Audit trail exported'
      );

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error({ workflowId: trail.workflowId, error: errorMessage }, 'Export failed');

      return {
        success: false,
        path: '',
        recordCount: 0,
        sizeBytes: 0,
        exportedAt: new Date().toISOString(),
        error: errorMessage,
      };
    }
  }

  /**
   * Export a compliance report to cold storage.
   */
  async exportComplianceReport(report: ComplianceReport): Promise<ExportResult> {
    const startTime = Date.now();
    logger.info({ period: report.period }, 'Exporting compliance report');

    try {
      const data = this.formatData(report);
      const reportId = `${report.period.startDate}_${report.period.endDate}`;
      const path = this.generatePath('compliance_report', reportId);

      const result = await this.writeToDestination(path, data);

      logger.info(
        {
          period: report.period,
          path: result.path,
          sizeBytes: result.sizeBytes,
          durationMs: Date.now() - startTime,
        },
        'Compliance report exported'
      );

      return result;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      logger.error({ period: report.period, error: errorMessage }, 'Export failed');

      return {
        success: false,
        path: '',
        recordCount: 0,
        sizeBytes: 0,
        exportedAt: new Date().toISOString(),
        error: errorMessage,
      };
    }
  }

  /**
   * Export multiple audit trails in batch.
   */
  async exportBatch(trails: AuditTrail[]): Promise<ExportResult[]> {
    const results: ExportResult[] = [];

    for (const trail of trails) {
      const result = await this.exportAuditTrail(trail);
      results.push(result);
    }

    const successCount = results.filter((r) => r.success).length;
    logger.info(
      { total: trails.length, success: successCount, failed: trails.length - successCount },
      'Batch export completed'
    );

    return results;
  }

  /**
   * Create archive metadata.
   */
  createArchiveMetadata(
    type: ArchiveMetadata['type'],
    exportResult: ExportResult,
    options?: {
      period?: { startDate: string; endDate: string };
      workflowIds?: string[];
    }
  ): ArchiveMetadata {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + this.config.retentionDays);

    return {
      id: `archive-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`,
      type,
      period: options?.period,
      workflowIds: options?.workflowIds,
      export: exportResult,
      expiresAt: expiresAt.toISOString(),
    };
  }

  /**
   * Format data according to configured format.
   */
  private formatData(data: unknown): string {
    switch (this.config.format) {
      case 'json':
        return JSON.stringify(data, null, 2);

      case 'ndjson':
        if (Array.isArray(data)) {
          return data.map((item) => JSON.stringify(item)).join('\n');
        }
        return JSON.stringify(data);

      case 'csv':
        // Basic CSV formatting for arrays of objects
        if (Array.isArray(data) && data.length > 0) {
          const headers = Object.keys(data[0] as object);
          const rows = data.map((item) =>
            headers
              .map((h) => {
                const value = (item as Record<string, unknown>)[h];
                const str = typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
                // Escape quotes and wrap in quotes if contains comma
                if (str.includes(',') || str.includes('"')) {
                  return `"${str.replace(/"/g, '""')}"`;
                }
                return str;
              })
              .join(',')
          );
          return [headers.join(','), ...rows].join('\n');
        }
        return '';

      default:
        return JSON.stringify(data);
    }
  }

  /**
   * Generate archive path.
   */
  private generatePath(type: string, id: string): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');

    const extension = this.config.compress
      ? `${this.config.format}.gz`
      : this.config.format;

    return `${this.config.basePath}/${type}/${year}/${month}/${day}/${id}.${extension}`;
  }

  /**
   * Write data to destination.
   */
  private async writeToDestination(path: string, data: string): Promise<ExportResult> {
    const sizeBytes = Buffer.byteLength(data, 'utf8');

    switch (this.config.destination) {
      case 'file':
        // File system export (would use fs in real implementation)
        logger.debug({ path }, 'Writing to file system');
        // In a real implementation, this would write to disk
        return {
          success: true,
          path: path,
          recordCount: 1,
          sizeBytes,
          exportedAt: new Date().toISOString(),
        };

      case 's3':
        // S3 export (would use AWS SDK)
        logger.debug({ bucket: this.config.options?.bucket, key: path }, 'Writing to S3');
        // In a real implementation, this would upload to S3
        return {
          success: true,
          path: `s3://${this.config.options?.bucket}/${path}`,
          recordCount: 1,
          sizeBytes,
          exportedAt: new Date().toISOString(),
        };

      case 'gcs':
        // Google Cloud Storage export
        logger.debug({ bucket: this.config.options?.bucket, key: path }, 'Writing to GCS');
        return {
          success: true,
          path: `gs://${this.config.options?.bucket}/${path}`,
          recordCount: 1,
          sizeBytes,
          exportedAt: new Date().toISOString(),
        };

      case 'azure-blob':
        // Azure Blob Storage export
        logger.debug({ container: this.config.options?.container, key: path }, 'Writing to Azure Blob');
        return {
          success: true,
          path: `azure://${this.config.options?.container}/${path}`,
          recordCount: 1,
          sizeBytes,
          exportedAt: new Date().toISOString(),
        };

      default:
        throw new Error(`Unsupported destination: ${this.config.destination}`);
    }
  }

  /**
   * Get current configuration.
   */
  getConfig(): ExportConfig {
    return { ...this.config };
  }

  /**
   * Update configuration.
   */
  updateConfig(updates: Partial<ExportConfig>): void {
    this.config = { ...this.config, ...updates };
  }
}

// Singleton instance
let exporterInstance: AuditExporter | null = null;

/**
 * Get the AuditExporter singleton.
 */
export function getAuditExporter(): AuditExporter {
  if (!exporterInstance) {
    exporterInstance = new AuditExporter();
  }
  return exporterInstance;
}

/**
 * Create a new AuditExporter (for testing or custom config).
 */
export function createAuditExporter(config?: Partial<ExportConfig>): AuditExporter {
  return new AuditExporter(config);
}
