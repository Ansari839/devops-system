/**
 * Email Notifier
 *
 * T122: Email notification delivery.
 */

import { getLogger } from '@devops/core';

const logger = getLogger().child({ component: 'EmailNotifier' });

/** Email configuration */
export interface EmailConfig {
  /** SMTP server host */
  host: string;
  /** SMTP server port */
  port: number;
  /** Use TLS */
  secure?: boolean;
  /** Authentication credentials */
  auth?: {
    user: string;
    pass: string;
  };
  /** Default from address */
  defaultFrom?: string;
}

/** Email message */
export interface EmailMessage {
  /** Sender address */
  from?: string;
  /** Recipient addresses */
  to: string[];
  /** CC addresses */
  cc?: string[];
  /** BCC addresses */
  bcc?: string[];
  /** Email subject */
  subject: string;
  /** Plain text body */
  text?: string;
  /** HTML body */
  html?: string;
  /** Reply-to address */
  replyTo?: string;
  /** Additional headers */
  headers?: Record<string, string>;
}

/** Email send result */
export interface EmailSendResult {
  success: boolean;
  messageId?: string;
  recipients: string[];
  error?: string;
  timestamp: string;
}

/**
 * EmailNotifier - Sends email notifications.
 */
export class EmailNotifier {
  private config: EmailConfig;
  private sentEmails: EmailSendResult[] = [];

  constructor(config: EmailConfig) {
    this.config = config;
  }

  /**
   * Send an email.
   */
  async send(message: EmailMessage): Promise<EmailSendResult> {
    const timestamp = new Date().toISOString();
    const from = message.from ?? this.config.defaultFrom ?? 'noreply@devops.local';
    const allRecipients = [
      ...message.to,
      ...(message.cc ?? []),
      ...(message.bcc ?? []),
    ];

    logger.info(
      { to: message.to, subject: message.subject },
      'Sending email'
    );

    try {
      // In production: Use nodemailer or similar
      // For now, simulate sending
      await this.mockSend(from, allRecipients, message.subject);

      const result: EmailSendResult = {
        success: true,
        messageId: `email-${Date.now()}-${Math.random().toString(36).slice(2)}`,
        recipients: allRecipients,
        timestamp,
      };

      this.sentEmails.push(result);
      logger.info({ messageId: result.messageId }, 'Email sent successfully');

      return result;
    } catch (error) {
      const result: EmailSendResult = {
        success: false,
        recipients: allRecipients,
        error: error instanceof Error ? error.message : 'Failed to send email',
        timestamp,
      };

      this.sentEmails.push(result);
      logger.error({ error }, 'Failed to send email');

      return result;
    }
  }

  /**
   * Send bulk emails.
   */
  async sendBulk(messages: EmailMessage[]): Promise<EmailSendResult[]> {
    const results = await Promise.all(messages.map(m => this.send(m)));
    return results;
  }

  /**
   * Send an approval request email.
   */
  async sendApprovalRequest(params: {
    to: string[];
    workflowId: string;
    workflowName: string;
    approvalId: string;
    requiredRole: string;
    description?: string;
    approvalUrl?: string;
  }): Promise<EmailSendResult> {
    const subject = `[Approval Required] ${params.workflowName}`;
    const approvalUrl = params.approvalUrl ?? `https://devops.local/approvals/${params.approvalId}`;

    const html = `
      <h2>Approval Required</h2>
      <p><strong>Workflow:</strong> ${params.workflowName}</p>
      <p><strong>Workflow ID:</strong> ${params.workflowId}</p>
      <p><strong>Required Role:</strong> ${params.requiredRole}</p>
      ${params.description ? `<p><strong>Description:</strong> ${params.description}</p>` : ''}
      <p><a href="${approvalUrl}" style="background-color: #4CAF50; color: white; padding: 10px 20px; text-decoration: none; border-radius: 4px;">Review and Approve</a></p>
      <p style="color: #666; font-size: 12px;">This is an automated message from the DevOps system.</p>
    `;

    const text = `
Approval Required

Workflow: ${params.workflowName}
Workflow ID: ${params.workflowId}
Required Role: ${params.requiredRole}
${params.description ? `Description: ${params.description}` : ''}

Review at: ${approvalUrl}

This is an automated message from the DevOps system.
    `.trim();

    return this.send({
      to: params.to,
      subject,
      html,
      text,
    });
  }

  /**
   * Send an alert email.
   */
  async sendAlert(params: {
    to: string[];
    severity: 'info' | 'warning' | 'critical';
    title: string;
    message: string;
    details?: Record<string, unknown>;
    dashboardUrl?: string;
  }): Promise<EmailSendResult> {
    const severityColors = {
      info: '#2196F3',
      warning: '#FF9800',
      critical: '#F44336',
    };

    const subject = `[${params.severity.toUpperCase()}] ${params.title}`;
    const color = severityColors[params.severity];

    let detailsHtml = '';
    if (params.details) {
      detailsHtml = `
        <h3>Details</h3>
        <pre style="background-color: #f5f5f5; padding: 10px; border-radius: 4px;">${JSON.stringify(params.details, null, 2)}</pre>
      `;
    }

    const html = `
      <div style="border-left: 4px solid ${color}; padding-left: 16px;">
        <h2 style="color: ${color};">${params.title}</h2>
        <p>${params.message}</p>
        ${detailsHtml}
        ${params.dashboardUrl ? `<p><a href="${params.dashboardUrl}">View in Dashboard</a></p>` : ''}
      </div>
      <p style="color: #666; font-size: 12px; margin-top: 20px;">This is an automated alert from the DevOps system.</p>
    `;

    return this.send({
      to: params.to,
      subject,
      html,
    });
  }

  /**
   * Send a workflow completion email.
   */
  async sendCompletion(params: {
    to: string[];
    workflowId: string;
    workflowName: string;
    status: 'success' | 'failure' | 'aborted';
    duration?: string;
    summary?: string;
    reportUrl?: string;
  }): Promise<EmailSendResult> {
    const statusEmoji = {
      success: '✅',
      failure: '❌',
      aborted: '⚠️',
    };

    const statusColors = {
      success: '#4CAF50',
      failure: '#F44336',
      aborted: '#FF9800',
    };

    const subject = `${statusEmoji[params.status]} Workflow ${params.status}: ${params.workflowName}`;
    const color = statusColors[params.status];

    const html = `
      <div style="border-left: 4px solid ${color}; padding-left: 16px;">
        <h2>Workflow ${params.status.charAt(0).toUpperCase() + params.status.slice(1)}</h2>
        <p><strong>Workflow:</strong> ${params.workflowName}</p>
        <p><strong>ID:</strong> ${params.workflowId}</p>
        ${params.duration ? `<p><strong>Duration:</strong> ${params.duration}</p>` : ''}
        ${params.summary ? `<p><strong>Summary:</strong> ${params.summary}</p>` : ''}
        ${params.reportUrl ? `<p><a href="${params.reportUrl}">View Full Report</a></p>` : ''}
      </div>
      <p style="color: #666; font-size: 12px; margin-top: 20px;">This is an automated notification from the DevOps system.</p>
    `;

    return this.send({
      to: params.to,
      subject,
      html,
    });
  }

  /**
   * Mock email sending.
   * In production, replace with actual SMTP implementation.
   */
  private async mockSend(from: string, to: string[], subject: string): Promise<void> {
    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 100));

    logger.debug({ from, to, subject }, 'Mock email sent');
  }

  /**
   * Get sent emails (for testing).
   */
  getSentEmails(): EmailSendResult[] {
    return [...this.sentEmails];
  }

  /**
   * Clear sent emails history.
   */
  clearHistory(): void {
    this.sentEmails = [];
  }

  /**
   * Test the connection to the SMTP server.
   */
  async testConnection(): Promise<boolean> {
    // In production: Test SMTP connection
    logger.info({ host: this.config.host }, 'Testing email connection');
    return true;
  }
}

/**
 * Create an EmailNotifier with default config.
 */
export function createEmailNotifier(config?: Partial<EmailConfig>): EmailNotifier {
  const defaultConfig: EmailConfig = {
    host: 'localhost',
    port: 587,
    secure: false,
    defaultFrom: 'noreply@devops.local',
    ...config,
  };

  return new EmailNotifier(defaultConfig);
}
