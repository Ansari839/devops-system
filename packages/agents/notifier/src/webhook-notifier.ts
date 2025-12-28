/**
 * Webhook Notifier
 *
 * T124: Generic webhook notification delivery.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'WebhookNotifier' });

/** Webhook configuration */
export interface WebhookConfig {
  /** Webhook ID */
  id: string;
  /** Webhook name */
  name: string;
  /** Webhook URL */
  url: string;
  /** HTTP method */
  method?: 'POST' | 'PUT' | 'PATCH';
  /** Custom headers */
  headers?: Record<string, string>;
  /** Authentication type */
  auth?: {
    type: 'basic' | 'bearer' | 'api-key';
    /** For basic: 'username:password' base64 encoded */
    /** For bearer: token */
    /** For api-key: key value */
    value: string;
    /** Header name for api-key auth */
    headerName?: string;
  };
  /** Request timeout in milliseconds */
  timeoutMs?: number;
  /** Retry configuration */
  retry?: {
    maxRetries: number;
    backoffMs: number[];
  };
  /** Whether to include timestamp in payload */
  includeTimestamp?: boolean;
  /** Event types this webhook should receive */
  events?: string[];
}

/** Webhook payload */
export interface WebhookPayload {
  /** Event type */
  event: string;
  /** Event data */
  data: Record<string, unknown>;
  /** Timestamp */
  timestamp?: string;
  /** Source system */
  source?: string;
  /** Correlation ID */
  correlationId?: string;
}

/** Webhook send result */
export interface WebhookSendResult {
  success: boolean;
  webhookId: string;
  statusCode?: number;
  response?: unknown;
  error?: string;
  retryCount: number;
  durationMs: number;
  timestamp: string;
}

/**
 * WebhookNotifier - Sends notifications to generic webhooks.
 */
export class WebhookNotifier {
  private webhooks: Map<string, WebhookConfig> = new Map();
  private sentWebhooks: WebhookSendResult[] = [];

  constructor(webhooks?: WebhookConfig[]) {
    if (webhooks) {
      for (const webhook of webhooks) {
        this.addWebhook(webhook);
      }
    }
  }

  /**
   * Add a webhook configuration.
   */
  addWebhook(config: WebhookConfig): void {
    this.webhooks.set(config.id, config);
    logger.info({ webhookId: config.id, name: config.name }, 'Webhook added');
  }

  /**
   * Remove a webhook configuration.
   */
  removeWebhook(webhookId: string): boolean {
    const removed = this.webhooks.delete(webhookId);
    if (removed) {
      logger.info({ webhookId }, 'Webhook removed');
    }
    return removed;
  }

  /**
   * Get a webhook configuration.
   */
  getWebhook(webhookId: string): WebhookConfig | undefined {
    return this.webhooks.get(webhookId);
  }

  /**
   * Get all webhooks.
   */
  getAllWebhooks(): WebhookConfig[] {
    return Array.from(this.webhooks.values());
  }

  /**
   * Send a payload to a specific webhook.
   */
  async send(webhookId: string, payload: WebhookPayload): Promise<WebhookSendResult> {
    const startTime = Date.now();
    const timestamp = new Date().toISOString();

    const webhook = this.webhooks.get(webhookId);
    if (!webhook) {
      return {
        success: false,
        webhookId,
        error: 'Webhook not found',
        retryCount: 0,
        durationMs: Date.now() - startTime,
        timestamp,
      };
    }

    logger.info({ webhookId, event: payload.event }, 'Sending webhook');

    // Check event filter
    if (webhook.events && !webhook.events.includes(payload.event)) {
      logger.debug({ webhookId, event: payload.event }, 'Event filtered out');
      return {
        success: true,
        webhookId,
        retryCount: 0,
        durationMs: Date.now() - startTime,
        timestamp,
      };
    }

    // Prepare payload
    const body = {
      ...payload,
      timestamp: webhook.includeTimestamp !== false ? timestamp : undefined,
      source: payload.source ?? 'devops-orchestrator',
    };

    // Execute with retry
    const maxRetries = webhook.retry?.maxRetries ?? 3;
    const backoffs = webhook.retry?.backoffMs ?? [1000, 2000, 4000];
    let lastError: string | undefined;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        const response = await this.executeRequest(webhook, body);

        const result: WebhookSendResult = {
          success: true,
          webhookId,
          statusCode: response.statusCode,
          response: response.body,
          retryCount: attempt,
          durationMs: Date.now() - startTime,
          timestamp,
        };

        this.sentWebhooks.push(result);
        logger.info({ webhookId, statusCode: response.statusCode }, 'Webhook sent successfully');

        return result;
      } catch (error) {
        lastError = error instanceof Error ? error.message : 'Unknown error';
        logger.warn({ webhookId, attempt, error: lastError }, 'Webhook attempt failed');

        if (attempt < maxRetries) {
          const backoff = backoffs[Math.min(attempt, backoffs.length - 1)];
          await new Promise(resolve => setTimeout(resolve, backoff));
        }
      }
    }

    const result: WebhookSendResult = {
      success: false,
      webhookId,
      error: lastError,
      retryCount: maxRetries,
      durationMs: Date.now() - startTime,
      timestamp,
    };

    this.sentWebhooks.push(result);
    logger.error({ webhookId, error: lastError }, 'Webhook failed after retries');

    return result;
  }

  /**
   * Send a payload to all matching webhooks.
   */
  async broadcast(payload: WebhookPayload): Promise<WebhookSendResult[]> {
    const results: WebhookSendResult[] = [];

    for (const webhook of this.webhooks.values()) {
      // Check event filter
      if (webhook.events && !webhook.events.includes(payload.event)) {
        continue;
      }

      const result = await this.send(webhook.id, payload);
      results.push(result);
    }

    return results;
  }

  /**
   * Send approval request to webhooks.
   */
  async sendApprovalRequest(params: {
    webhookIds?: string[];
    workflowId: string;
    workflowName: string;
    approvalId: string;
    requiredRole: string;
    description?: string;
    approvalUrl?: string;
  }): Promise<WebhookSendResult[]> {
    const payload: WebhookPayload = {
      event: 'approval.requested',
      data: {
        workflowId: params.workflowId,
        workflowName: params.workflowName,
        approvalId: params.approvalId,
        requiredRole: params.requiredRole,
        description: params.description,
        approvalUrl: params.approvalUrl ?? `https://devops.local/approvals/${params.approvalId}`,
      },
    };

    if (params.webhookIds) {
      const results: WebhookSendResult[] = [];
      for (const webhookId of params.webhookIds) {
        results.push(await this.send(webhookId, payload));
      }
      return results;
    }

    return this.broadcast(payload);
  }

  /**
   * Send alert to webhooks.
   */
  async sendAlert(params: {
    webhookIds?: string[];
    severity: 'info' | 'warning' | 'critical';
    title: string;
    message: string;
    details?: Record<string, unknown>;
  }): Promise<WebhookSendResult[]> {
    const payload: WebhookPayload = {
      event: `alert.${params.severity}`,
      data: {
        severity: params.severity,
        title: params.title,
        message: params.message,
        details: params.details,
      },
    };

    if (params.webhookIds) {
      const results: WebhookSendResult[] = [];
      for (const webhookId of params.webhookIds) {
        results.push(await this.send(webhookId, payload));
      }
      return results;
    }

    return this.broadcast(payload);
  }

  /**
   * Send workflow completion to webhooks.
   */
  async sendCompletion(params: {
    webhookIds?: string[];
    workflowId: string;
    workflowName: string;
    status: 'success' | 'failure' | 'aborted';
    duration?: string;
    summary?: string;
  }): Promise<WebhookSendResult[]> {
    const payload: WebhookPayload = {
      event: `workflow.${params.status}`,
      data: {
        workflowId: params.workflowId,
        workflowName: params.workflowName,
        status: params.status,
        duration: params.duration,
        summary: params.summary,
      },
    };

    if (params.webhookIds) {
      const results: WebhookSendResult[] = [];
      for (const webhookId of params.webhookIds) {
        results.push(await this.send(webhookId, payload));
      }
      return results;
    }

    return this.broadcast(payload);
  }

  /**
   * Execute HTTP request to webhook.
   * In production, replace with actual HTTP client.
   */
  private async executeRequest(
    webhook: WebhookConfig,
    body: Record<string, unknown>
  ): Promise<{ statusCode: number; body: unknown }> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 50));

    // Mock response
    logger.debug(
      { webhookId: webhook.id, url: webhook.url, method: webhook.method ?? 'POST' },
      'Mock webhook request executed'
    );

    return {
      statusCode: 200,
      body: { success: true, received: true },
    };
  }

  /**
   * Get sent webhooks (for testing).
   */
  getSentWebhooks(): WebhookSendResult[] {
    return [...this.sentWebhooks];
  }

  /**
   * Clear sent webhooks history.
   */
  clearHistory(): void {
    this.sentWebhooks = [];
  }

  /**
   * Test a webhook connection.
   */
  async testWebhook(webhookId: string): Promise<WebhookSendResult> {
    return this.send(webhookId, {
      event: 'test',
      data: { message: 'Test webhook connection' },
    });
  }
}

/**
 * Create a WebhookNotifier.
 */
export function createWebhookNotifier(webhooks?: WebhookConfig[]): WebhookNotifier {
  return new WebhookNotifier(webhooks);
}
