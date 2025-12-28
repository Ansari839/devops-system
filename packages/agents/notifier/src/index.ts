/**
 * Notifier Agent Package
 *
 * T125: Exports for the notifier agent package.
 */

// Main agent
export {
  NotifierAgent,
  getNotifierAgent,
  createNotifierAgent,
  type NotifierTaskType,
  type NotificationChannelConfig,
  type NotificationRecipients,
  type SendApprovalRequestInputs,
  type SendAlertInputs,
  type SendCompletionInputs,
  type SendCustomInputs,
  type NotificationResult,
  type NotifierOutputs,
} from './notifier-agent.js';

// Email notifier
export {
  EmailNotifier,
  createEmailNotifier,
  type EmailConfig,
  type EmailMessage,
  type EmailSendResult,
} from './email-notifier.js';

// Slack notifier
export {
  SlackNotifier,
  createSlackNotifier,
  type SlackConfig,
  type SlackMessage,
  type SlackField,
  type SlackAttachment,
  type SlackBlock,
  type SlackSendResult,
} from './slack-notifier.js';

// Webhook notifier
export {
  WebhookNotifier,
  createWebhookNotifier,
  type WebhookConfig,
  type WebhookPayload,
  type WebhookSendResult,
} from './webhook-notifier.js';
