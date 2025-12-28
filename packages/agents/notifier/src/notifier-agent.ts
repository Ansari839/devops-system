/**
 * Notifier Agent
 *
 * T121: Agent responsible for notification delivery via email, Slack, and webhooks.
 */

import type { AgentType } from '@devops/core';
import { BaseAgent, type TaskContext, type TaskResult, getLogger, createReport, type Report } from '@devops/core';
import { EmailNotifier, createEmailNotifier, type EmailConfig, type EmailSendResult } from './email-notifier.js';
import { SlackNotifier, createSlackNotifier, type SlackConfig, type SlackSendResult } from './slack-notifier.js';
import {
  WebhookNotifier,
  createWebhookNotifier,
  type WebhookConfig,
  type WebhookSendResult,
} from './webhook-notifier.js';

const logger = getLogger().child({ component: 'NotifierAgent' });

/** Notifier task types */
export type NotifierTaskType =
  | 'send_approval_request'
  | 'send_alert'
  | 'send_completion'
  | 'send_custom';

/** Notification channel configuration */
export interface NotificationChannelConfig {
  email?: EmailConfig;
  slack?: SlackConfig;
  webhooks?: WebhookConfig[];
}

/** Notification recipients */
export interface NotificationRecipients {
  /** Email addresses */
  email?: string[];
  /** Slack channel(s) */
  slack?: string[];
  /** Webhook IDs */
  webhooks?: string[];
}

/** Send approval request inputs */
export interface SendApprovalRequestInputs {
  taskType: 'send_approval_request';
  /** Recipients */
  recipients: NotificationRecipients;
  /** Workflow ID */
  workflowId: string;
  /** Workflow name */
  workflowName: string;
  /** Approval ID */
  approvalId: string;
  /** Required role */
  requiredRole: string;
  /** Description */
  description?: string;
  /** Approval URL */
  approvalUrl?: string;
}

/** Send alert inputs */
export interface SendAlertInputs {
  taskType: 'send_alert';
  /** Recipients */
  recipients: NotificationRecipients;
  /** Alert severity */
  severity: 'info' | 'warning' | 'critical';
  /** Alert title */
  title: string;
  /** Alert message */
  message: string;
  /** Additional details */
  details?: Record<string, unknown>;
  /** Dashboard URL */
  dashboardUrl?: string;
}

/** Send completion inputs */
export interface SendCompletionInputs {
  taskType: 'send_completion';
  /** Recipients */
  recipients: NotificationRecipients;
  /** Workflow ID */
  workflowId: string;
  /** Workflow name */
  workflowName: string;
  /** Workflow status */
  status: 'success' | 'failure' | 'aborted';
  /** Duration */
  duration?: string;
  /** Summary */
  summary?: string;
  /** Report URL */
  reportUrl?: string;
}

/** Send custom notification inputs */
export interface SendCustomInputs {
  taskType: 'send_custom';
  /** Recipients */
  recipients: NotificationRecipients;
  /** Subject (for email) */
  subject?: string;
  /** Message text */
  message: string;
  /** HTML content (for email) */
  html?: string;
  /** Attachments (for Slack) */
  attachments?: Array<{
    color?: string;
    title?: string;
    text?: string;
    fields?: Array<{ title: string; value: string; short?: boolean }>;
  }>;
}

/** Notification result */
export interface NotificationResult {
  channel: 'email' | 'slack' | 'webhook';
  success: boolean;
  details?: EmailSendResult | SlackSendResult | WebhookSendResult;
  error?: string;
}

/** Notifier outputs */
export interface NotifierOutputs {
  sent: number;
  failed: number;
  results: NotificationResult[];
  error?: string;
}

/**
 * NotifierAgent - Handles notification delivery across multiple channels.
 */
export class NotifierAgent extends BaseAgent {
  readonly type: AgentType = 'notifier';

  private emailNotifier: EmailNotifier | null = null;
  private slackNotifier: SlackNotifier | null = null;
  private webhookNotifier: WebhookNotifier;

  constructor(config?: NotificationChannelConfig) {
    super({
      taskTimeoutMs: 60000, // 1 minute for notifications
      maxConcurrency: 10,
    });

    // Initialize email notifier if configured
    if (config?.email) {
      this.emailNotifier = createEmailNotifier(config.email);
    }

    // Initialize Slack notifier if configured
    if (config?.slack) {
      this.slackNotifier = createSlackNotifier(config.slack);
    }

    // Initialize webhook notifier
    this.webhookNotifier = createWebhookNotifier(config?.webhooks);
  }

  /**
   * Initialize the notifier agent.
   */
  protected async onInitialize(): Promise<void> {
    logger.info({ agentId: this.id }, 'Initializing Notifier Agent');

    // Test connections
    if (this.emailNotifier) {
      await this.emailNotifier.testConnection();
    }
    if (this.slackNotifier) {
      await this.slackNotifier.testConnection();
    }

    logger.info('Notifier Agent initialized');
  }

  /**
   * Stop the notifier agent.
   */
  protected async onStop(): Promise<void> {
    logger.info('Stopping Notifier Agent');

    // Clear history
    this.emailNotifier?.clearHistory();
    this.slackNotifier?.clearHistory();
    this.webhookNotifier.clearHistory();

    logger.info('Notifier Agent stopped');
  }

  /**
   * Execute a notifier task.
   */
  protected async execute(context: TaskContext): Promise<TaskResult> {
    const taskType = context.inputs.taskType as NotifierTaskType;

    logger.debug({ taskId: context.taskId, taskType }, 'Executing notifier task');

    switch (taskType) {
      case 'send_approval_request':
        return this.sendApprovalRequest(context.inputs as unknown as SendApprovalRequestInputs);

      case 'send_alert':
        return this.sendAlert(context.inputs as unknown as SendAlertInputs);

      case 'send_completion':
        return this.sendCompletion(context.inputs as unknown as SendCompletionInputs);

      case 'send_custom':
        return this.sendCustom(context.inputs as unknown as SendCustomInputs);

      default:
        return {
          status: 'failure',
          outputs: {
            error: `Unknown notifier task type: ${taskType}`,
          },
        };
    }
  }

  /**
   * Send approval request notifications.
   */
  private async sendApprovalRequest(inputs: SendApprovalRequestInputs): Promise<TaskResult> {
    const { recipients, workflowId, workflowName, approvalId, requiredRole, description, approvalUrl } = inputs;

    logger.info({ workflowId, approvalId }, 'Sending approval request notifications');

    const results: NotificationResult[] = [];

    // Send email notifications
    if (recipients.email?.length && this.emailNotifier) {
      try {
        const result = await this.emailNotifier.sendApprovalRequest({
          to: recipients.email,
          workflowId,
          workflowName,
          approvalId,
          requiredRole,
          description,
          approvalUrl,
        });
        results.push({ channel: 'email', success: result.success, details: result, error: result.error });
      } catch (error) {
        results.push({
          channel: 'email',
          success: false,
          error: error instanceof Error ? error.message : 'Email failed',
        });
      }
    }

    // Send Slack notifications
    if (recipients.slack?.length && this.slackNotifier) {
      for (const channel of recipients.slack) {
        try {
          const result = await this.slackNotifier.sendApprovalRequest({
            channel,
            workflowId,
            workflowName,
            approvalId,
            requiredRole,
            description,
            approvalUrl,
          });
          results.push({ channel: 'slack', success: result.success, details: result, error: result.error });
        } catch (error) {
          results.push({
            channel: 'slack',
            success: false,
            error: error instanceof Error ? error.message : 'Slack failed',
          });
        }
      }
    }

    // Send webhook notifications
    if (recipients.webhooks?.length) {
      const webhookResults = await this.webhookNotifier.sendApprovalRequest({
        webhookIds: recipients.webhooks,
        workflowId,
        workflowName,
        approvalId,
        requiredRole,
        description,
        approvalUrl,
      });
      for (const result of webhookResults) {
        results.push({ channel: 'webhook', success: result.success, details: result, error: result.error });
      }
    }

    return this.buildResult(results);
  }

  /**
   * Send alert notifications.
   */
  private async sendAlert(inputs: SendAlertInputs): Promise<TaskResult> {
    const { recipients, severity, title, message, details, dashboardUrl } = inputs;

    logger.info({ severity, title }, 'Sending alert notifications');

    const results: NotificationResult[] = [];

    // Send email notifications
    if (recipients.email?.length && this.emailNotifier) {
      try {
        const result = await this.emailNotifier.sendAlert({
          to: recipients.email,
          severity,
          title,
          message,
          details,
          dashboardUrl,
        });
        results.push({ channel: 'email', success: result.success, details: result, error: result.error });
      } catch (error) {
        results.push({
          channel: 'email',
          success: false,
          error: error instanceof Error ? error.message : 'Email failed',
        });
      }
    }

    // Send Slack notifications
    if (recipients.slack?.length && this.slackNotifier) {
      for (const channel of recipients.slack) {
        try {
          const result = await this.slackNotifier.sendAlert({
            channel,
            severity,
            title,
            message,
            details,
            dashboardUrl,
          });
          results.push({ channel: 'slack', success: result.success, details: result, error: result.error });
        } catch (error) {
          results.push({
            channel: 'slack',
            success: false,
            error: error instanceof Error ? error.message : 'Slack failed',
          });
        }
      }
    }

    // Send webhook notifications
    if (recipients.webhooks?.length) {
      const webhookResults = await this.webhookNotifier.sendAlert({
        webhookIds: recipients.webhooks,
        severity,
        title,
        message,
        details,
      });
      for (const result of webhookResults) {
        results.push({ channel: 'webhook', success: result.success, details: result, error: result.error });
      }
    }

    return this.buildResult(results);
  }

  /**
   * Send workflow completion notifications.
   */
  private async sendCompletion(inputs: SendCompletionInputs): Promise<TaskResult> {
    const { recipients, workflowId, workflowName, status, duration, summary, reportUrl } = inputs;

    logger.info({ workflowId, status }, 'Sending completion notifications');

    const results: NotificationResult[] = [];

    // Send email notifications
    if (recipients.email?.length && this.emailNotifier) {
      try {
        const result = await this.emailNotifier.sendCompletion({
          to: recipients.email,
          workflowId,
          workflowName,
          status,
          duration,
          summary,
          reportUrl,
        });
        results.push({ channel: 'email', success: result.success, details: result, error: result.error });
      } catch (error) {
        results.push({
          channel: 'email',
          success: false,
          error: error instanceof Error ? error.message : 'Email failed',
        });
      }
    }

    // Send Slack notifications
    if (recipients.slack?.length && this.slackNotifier) {
      for (const channel of recipients.slack) {
        try {
          const result = await this.slackNotifier.sendCompletion({
            channel,
            workflowId,
            workflowName,
            status,
            duration,
            summary,
            reportUrl,
          });
          results.push({ channel: 'slack', success: result.success, details: result, error: result.error });
        } catch (error) {
          results.push({
            channel: 'slack',
            success: false,
            error: error instanceof Error ? error.message : 'Slack failed',
          });
        }
      }
    }

    // Send webhook notifications
    if (recipients.webhooks?.length) {
      const webhookResults = await this.webhookNotifier.sendCompletion({
        webhookIds: recipients.webhooks,
        workflowId,
        workflowName,
        status,
        duration,
        summary,
      });
      for (const result of webhookResults) {
        results.push({ channel: 'webhook', success: result.success, details: result, error: result.error });
      }
    }

    return this.buildResult(results);
  }

  /**
   * Send custom notifications.
   */
  private async sendCustom(inputs: SendCustomInputs): Promise<TaskResult> {
    const { recipients, subject, message, html, attachments } = inputs;

    logger.info('Sending custom notifications');

    const results: NotificationResult[] = [];

    // Send email notifications
    if (recipients.email?.length && this.emailNotifier) {
      try {
        const result = await this.emailNotifier.send({
          to: recipients.email,
          subject: subject ?? 'DevOps Notification',
          text: message,
          html,
        });
        results.push({ channel: 'email', success: result.success, details: result, error: result.error });
      } catch (error) {
        results.push({
          channel: 'email',
          success: false,
          error: error instanceof Error ? error.message : 'Email failed',
        });
      }
    }

    // Send Slack notifications
    if (recipients.slack?.length && this.slackNotifier) {
      for (const channel of recipients.slack) {
        try {
          const result = await this.slackNotifier.send({
            channel,
            text: message,
            attachments: attachments?.map((a) => ({
              color: a.color,
              title: a.title,
              text: a.text,
              fields: a.fields,
            })),
          });
          results.push({ channel: 'slack', success: result.success, details: result, error: result.error });
        } catch (error) {
          results.push({
            channel: 'slack',
            success: false,
            error: error instanceof Error ? error.message : 'Slack failed',
          });
        }
      }
    }

    // Send webhook notifications
    if (recipients.webhooks?.length) {
      const webhookResults = await this.webhookNotifier.broadcast({
        event: 'notification.custom',
        data: { subject, message },
      });
      for (const result of webhookResults) {
        results.push({ channel: 'webhook', success: result.success, details: result, error: result.error });
      }
    }

    return this.buildResult(results);
  }

  /**
   * Build task result from notification results.
   */
  private buildResult(results: NotificationResult[]): TaskResult {
    const sent = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    const outputs: NotifierOutputs = {
      sent,
      failed,
      results,
    };

    if (failed === results.length && results.length > 0) {
      return {
        status: 'failure',
        outputs,
        errors: results
          .filter((r) => !r.success && r.error)
          .map((r) => ({
            code: `${r.channel.toUpperCase()}_FAILED`,
            message: r.error ?? 'Unknown error',
            recoverable: true,
          })),
      };
    }

    return {
      status: failed > 0 ? 'partial' : 'success',
      outputs,
    };
  }

  /**
   * Configure email notifier.
   */
  configureEmail(config: EmailConfig): void {
    this.emailNotifier = createEmailNotifier(config);
  }

  /**
   * Configure Slack notifier.
   */
  configureSlack(config: SlackConfig): void {
    this.slackNotifier = createSlackNotifier(config);
  }

  /**
   * Add a webhook.
   */
  addWebhook(config: WebhookConfig): void {
    this.webhookNotifier.addWebhook(config);
  }

  /**
   * Remove a webhook.
   */
  removeWebhook(webhookId: string): boolean {
    return this.webhookNotifier.removeWebhook(webhookId);
  }

  /**
   * Get the email notifier.
   */
  getEmailNotifier(): EmailNotifier | null {
    return this.emailNotifier;
  }

  /**
   * Get the Slack notifier.
   */
  getSlackNotifier(): SlackNotifier | null {
    return this.slackNotifier;
  }

  /**
   * Get the webhook notifier.
   */
  getWebhookNotifier(): WebhookNotifier {
    return this.webhookNotifier;
  }

  /**
   * Generate notification report.
   */
  generateReport(
    taskId: string,
    status: 'success' | 'failure' | 'partial',
    outputs: NotifierOutputs,
    startedAt: string,
    durationMs: number
  ): Report {
    return createReport({
      taskId,
      agent: 'notifier',
      status,
      startedAt,
      completedAt: new Date().toISOString(),
      inputs: {},
      outputs,
      metrics: {
        durationMs,
        notificationsSent: outputs.sent,
        notificationsFailed: outputs.failed,
      },
    });
  }
}

// Singleton instance
let notifierInstance: NotifierAgent | null = null;

/**
 * Get the Notifier Agent instance.
 */
export function getNotifierAgent(): NotifierAgent {
  if (!notifierInstance) {
    notifierInstance = new NotifierAgent();
  }
  return notifierInstance;
}

/**
 * Create a new Notifier Agent (for testing).
 */
export function createNotifierAgent(config?: NotificationChannelConfig): NotifierAgent {
  return new NotifierAgent(config);
}
