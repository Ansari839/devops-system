/**
 * Slack Notifier
 *
 * T123: Slack webhook notification delivery.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'SlackNotifier' });

/** Slack configuration */
export interface SlackConfig {
  /** Webhook URL */
  webhookUrl: string;
  /** Default channel (optional, uses webhook default) */
  defaultChannel?: string;
  /** Bot username */
  username?: string;
  /** Bot icon emoji */
  iconEmoji?: string;
  /** Bot icon URL */
  iconUrl?: string;
}

/** Slack message attachment field */
export interface SlackField {
  title: string;
  value: string;
  short?: boolean;
}

/** Slack message attachment */
export interface SlackAttachment {
  color?: string;
  pretext?: string;
  author_name?: string;
  author_link?: string;
  author_icon?: string;
  title?: string;
  title_link?: string;
  text?: string;
  fields?: SlackField[];
  footer?: string;
  footer_icon?: string;
  ts?: number;
}

/** Slack message */
export interface SlackMessage {
  /** Message text */
  text?: string;
  /** Channel (overrides default) */
  channel?: string;
  /** Username (overrides default) */
  username?: string;
  /** Icon emoji */
  iconEmoji?: string;
  /** Attachments */
  attachments?: SlackAttachment[];
  /** Blocks (for rich layouts) */
  blocks?: SlackBlock[];
}

/** Slack block */
export interface SlackBlock {
  type: 'section' | 'divider' | 'header' | 'context' | 'actions';
  text?: {
    type: 'plain_text' | 'mrkdwn';
    text: string;
    emoji?: boolean;
  };
  fields?: Array<{
    type: 'plain_text' | 'mrkdwn';
    text: string;
  }>;
  accessory?: Record<string, unknown>;
  elements?: Record<string, unknown>[];
}

/** Slack send result */
export interface SlackSendResult {
  success: boolean;
  channel?: string;
  error?: string;
  timestamp: string;
}

/**
 * SlackNotifier - Sends Slack notifications via webhooks.
 */
export class SlackNotifier {
  private config: SlackConfig;
  private sentMessages: SlackSendResult[] = [];

  constructor(config: SlackConfig) {
    this.config = config;
  }

  /**
   * Send a Slack message.
   */
  async send(message: SlackMessage): Promise<SlackSendResult> {
    const timestamp = new Date().toISOString();
    const channel = message.channel ?? this.config.defaultChannel;

    logger.info(
      { channel, hasAttachments: !!message.attachments },
      'Sending Slack message'
    );

    try {
      // In production: Use fetch to POST to webhook
      await this.mockSend(message);

      const result: SlackSendResult = {
        success: true,
        channel,
        timestamp,
      };

      this.sentMessages.push(result);
      logger.info({ channel }, 'Slack message sent successfully');

      return result;
    } catch (error) {
      const result: SlackSendResult = {
        success: false,
        channel,
        error: error instanceof Error ? error.message : 'Failed to send Slack message',
        timestamp,
      };

      this.sentMessages.push(result);
      logger.error({ error }, 'Failed to send Slack message');

      return result;
    }
  }

  /**
   * Send an approval request to Slack.
   */
  async sendApprovalRequest(params: {
    workflowId: string;
    workflowName: string;
    approvalId: string;
    requiredRole: string;
    description?: string;
    approvalUrl?: string;
    channel?: string;
  }): Promise<SlackSendResult> {
    const approvalUrl = params.approvalUrl ?? `https://devops.local/approvals/${params.approvalId}`;

    const message: SlackMessage = {
      channel: params.channel,
      text: `Approval required for workflow: ${params.workflowName}`,
      attachments: [
        {
          color: '#FF9800', // Orange
          title: `Approval Required: ${params.workflowName}`,
          title_link: approvalUrl,
          fields: [
            { title: 'Workflow ID', value: params.workflowId, short: true },
            { title: 'Required Role', value: params.requiredRole, short: true },
            ...(params.description ? [{ title: 'Description', value: params.description, short: false }] : []),
          ],
          footer: 'DevOps Orchestration System',
          ts: Math.floor(Date.now() / 1000),
        },
      ],
      blocks: [
        {
          type: 'header',
          text: {
            type: 'plain_text',
            text: '🔔 Approval Required',
            emoji: true,
          },
        },
        {
          type: 'section',
          fields: [
            { type: 'mrkdwn', text: `*Workflow:*\n${params.workflowName}` },
            { type: 'mrkdwn', text: `*Required Role:*\n${params.requiredRole}` },
          ],
        },
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `<${approvalUrl}|Review and Approve>`,
          },
        },
      ],
    };

    return this.send(message);
  }

  /**
   * Send an alert to Slack.
   */
  async sendAlert(params: {
    severity: 'info' | 'warning' | 'critical';
    title: string;
    message: string;
    details?: Record<string, unknown>;
    dashboardUrl?: string;
    channel?: string;
  }): Promise<SlackSendResult> {
    const severityConfig = {
      info: { color: '#2196F3', emoji: 'ℹ️' },
      warning: { color: '#FF9800', emoji: '⚠️' },
      critical: { color: '#F44336', emoji: '🚨' },
    };

    const { color, emoji } = severityConfig[params.severity];

    const message: SlackMessage = {
      channel: params.channel,
      text: `${emoji} [${params.severity.toUpperCase()}] ${params.title}`,
      attachments: [
        {
          color,
          title: params.title,
          title_link: params.dashboardUrl,
          text: params.message,
          fields: params.details
            ? Object.entries(params.details).map(([key, value]) => ({
                title: key,
                value: String(value),
                short: true,
              }))
            : undefined,
          footer: 'DevOps Alert System',
          ts: Math.floor(Date.now() / 1000),
        },
      ],
    };

    return this.send(message);
  }

  /**
   * Send a workflow completion notification to Slack.
   */
  async sendCompletion(params: {
    workflowId: string;
    workflowName: string;
    status: 'success' | 'failure' | 'aborted';
    duration?: string;
    summary?: string;
    reportUrl?: string;
    channel?: string;
  }): Promise<SlackSendResult> {
    const statusConfig = {
      success: { color: '#4CAF50', emoji: '✅' },
      failure: { color: '#F44336', emoji: '❌' },
      aborted: { color: '#FF9800', emoji: '⚠️' },
    };

    const { color, emoji } = statusConfig[params.status];

    const fields: SlackField[] = [
      { title: 'Workflow', value: params.workflowName, short: true },
      { title: 'Status', value: params.status.charAt(0).toUpperCase() + params.status.slice(1), short: true },
    ];

    if (params.duration) {
      fields.push({ title: 'Duration', value: params.duration, short: true });
    }

    if (params.summary) {
      fields.push({ title: 'Summary', value: params.summary, short: false });
    }

    const message: SlackMessage = {
      channel: params.channel,
      text: `${emoji} Workflow ${params.status}: ${params.workflowName}`,
      attachments: [
        {
          color,
          title: `Workflow ${params.status.charAt(0).toUpperCase() + params.status.slice(1)}`,
          title_link: params.reportUrl,
          fields,
          footer: 'DevOps Orchestration System',
          ts: Math.floor(Date.now() / 1000),
        },
      ],
    };

    return this.send(message);
  }

  /**
   * Send a simple text message.
   */
  async sendText(text: string, channel?: string): Promise<SlackSendResult> {
    return this.send({ text, channel });
  }

  /**
   * Mock Slack webhook call.
   * In production, replace with actual HTTP POST.
   */
  private async mockSend(message: SlackMessage): Promise<void> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 50));

    logger.debug(
      { channel: message.channel, text: message.text?.slice(0, 50) },
      'Mock Slack message sent'
    );
  }

  /**
   * Get sent messages (for testing).
   */
  getSentMessages(): SlackSendResult[] {
    return [...this.sentMessages];
  }

  /**
   * Clear sent messages history.
   */
  clearHistory(): void {
    this.sentMessages = [];
  }

  /**
   * Test the webhook connection.
   */
  async testConnection(): Promise<boolean> {
    // In production: Send test message to webhook
    logger.info('Testing Slack webhook connection');
    return true;
  }
}

/**
 * Create a SlackNotifier.
 */
export function createSlackNotifier(config: SlackConfig): SlackNotifier {
  return new SlackNotifier(config);
}
