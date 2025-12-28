/**
 * Alert Checker
 *
 * T118: Alert threshold monitoring functionality.
 */

import { getLogger, EventEmitter, type EventHandler, type EventType } from '@devops/core';
import type { CollectedMetric } from './metrics-collector.js';

const logger = getLogger().child({ component: 'AlertChecker' });

/** Alert severity levels */
export type AlertSeverity = 'info' | 'warning' | 'critical';

/** Alert state */
export type AlertState = 'inactive' | 'pending' | 'firing' | 'resolved';

/** Comparison operators for thresholds */
export type ComparisonOperator = 'gt' | 'gte' | 'lt' | 'lte' | 'eq' | 'neq';

/** Alert rule definition */
export interface AlertRule {
  name: string;
  description?: string;
  metricName: string;
  labels?: Record<string, string>;
  operator: ComparisonOperator;
  threshold: number;
  forDuration?: string; // e.g., "5m", "1h"
  severity: AlertSeverity;
  annotations?: Record<string, string>;
  enabled: boolean;
}

/** Active alert */
export interface Alert {
  id: string;
  ruleName: string;
  severity: AlertSeverity;
  state: AlertState;
  value: number;
  threshold: number;
  message: string;
  labels: Record<string, string>;
  annotations?: Record<string, string>;
  startsAt?: string;
  endsAt?: string;
  lastEvaluated: string;
}

/** Alert evaluation result */
export interface AlertEvaluationResult {
  rule: AlertRule;
  firing: boolean;
  value?: number;
  alert?: Alert;
}

/** Alert summary */
export interface AlertSummary {
  total: number;
  firing: number;
  pending: number;
  resolved: number;
  bySeverity: {
    info: number;
    warning: number;
    critical: number;
  };
}

/**
 * AlertChecker - Evaluates metrics against alert rules.
 */
export class AlertChecker {
  private rules: Map<string, AlertRule> = new Map();
  private alerts: Map<string, Alert> = new Map();
  private pendingAlerts: Map<string, { since: number; count: number }> = new Map();
  private eventEmitter: EventEmitter;
  private idCounter = 0;

  constructor() {
    this.eventEmitter = new EventEmitter();
  }

  /**
   * Add an alert rule.
   */
  addRule(rule: AlertRule): void {
    this.rules.set(rule.name, rule);
    logger.info({ ruleName: rule.name }, 'Alert rule added');
  }

  /**
   * Remove an alert rule.
   */
  removeRule(ruleName: string): boolean {
    const removed = this.rules.delete(ruleName);
    if (removed) {
      logger.info({ ruleName }, 'Alert rule removed');
    }
    return removed;
  }

  /**
   * Get all rules.
   */
  getRules(): AlertRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * Get a specific rule.
   */
  getRule(ruleName: string): AlertRule | undefined {
    return this.rules.get(ruleName);
  }

  /**
   * Enable or disable a rule.
   */
  setRuleEnabled(ruleName: string, enabled: boolean): boolean {
    const rule = this.rules.get(ruleName);
    if (rule) {
      rule.enabled = enabled;
      return true;
    }
    return false;
  }

  /**
   * Evaluate all rules against provided metrics.
   */
  evaluate(metrics: CollectedMetric[]): AlertEvaluationResult[] {
    const results: AlertEvaluationResult[] = [];
    const now = new Date().toISOString();

    for (const rule of this.rules.values()) {
      if (!rule.enabled) continue;

      const result = this.evaluateRule(rule, metrics, now);
      results.push(result);

      if (result.firing && result.alert) {
        this.handleFiringAlert(result.alert);
      } else {
        this.handleResolvedAlert(rule.name);
      }
    }

    return results;
  }

  /**
   * Evaluate a single rule.
   */
  private evaluateRule(
    rule: AlertRule,
    metrics: CollectedMetric[],
    timestamp: string
  ): AlertEvaluationResult {
    // Find matching metrics
    const matchingMetrics = metrics.filter(m => {
      if (m.name !== rule.metricName) return false;

      if (rule.labels) {
        for (const [key, value] of Object.entries(rule.labels)) {
          if (m.labels?.[key] !== value) return false;
        }
      }

      return true;
    });

    if (matchingMetrics.length === 0) {
      return { rule, firing: false };
    }

    // Use the first matching metric (could aggregate in production)
    const metric = matchingMetrics[0];
    const firing = this.compare(metric.value, rule.operator, rule.threshold);

    if (!firing) {
      return { rule, firing: false, value: metric.value };
    }

    // Check pending duration
    if (rule.forDuration) {
      const pending = this.pendingAlerts.get(rule.name);
      const forMs = this.parseDuration(rule.forDuration);

      if (!pending) {
        this.pendingAlerts.set(rule.name, { since: Date.now(), count: 1 });
        return { rule, firing: false, value: metric.value }; // Still pending
      }

      if (Date.now() - pending.since < forMs) {
        pending.count++;
        return { rule, firing: false, value: metric.value }; // Still pending
      }
    }

    // Alert is firing
    const alert: Alert = {
      id: `alert-${++this.idCounter}`,
      ruleName: rule.name,
      severity: rule.severity,
      state: 'firing',
      value: metric.value,
      threshold: rule.threshold,
      message: this.formatMessage(rule, metric.value),
      labels: { ...rule.labels, ...metric.labels },
      annotations: rule.annotations,
      startsAt: timestamp,
      lastEvaluated: timestamp,
    };

    return { rule, firing: true, value: metric.value, alert };
  }

  /**
   * Compare value against threshold.
   */
  private compare(value: number, operator: ComparisonOperator, threshold: number): boolean {
    switch (operator) {
      case 'gt':
        return value > threshold;
      case 'gte':
        return value >= threshold;
      case 'lt':
        return value < threshold;
      case 'lte':
        return value <= threshold;
      case 'eq':
        return value === threshold;
      case 'neq':
        return value !== threshold;
      default:
        return false;
    }
  }

  /**
   * Format alert message.
   */
  private formatMessage(rule: AlertRule, value: number): string {
    const opSymbols: Record<ComparisonOperator, string> = {
      gt: '>',
      gte: '>=',
      lt: '<',
      lte: '<=',
      eq: '==',
      neq: '!=',
    };

    return (
      rule.description ??
      `${rule.metricName} is ${value} (${opSymbols[rule.operator]} ${rule.threshold})`
    );
  }

  /**
   * Parse duration string to milliseconds.
   */
  private parseDuration(duration: string): number {
    const match = duration.match(/^(\d+)(s|m|h)$/);
    if (!match) return 0;

    const value = parseInt(match[1], 10);
    const unit = match[2];

    switch (unit) {
      case 's':
        return value * 1000;
      case 'm':
        return value * 60 * 1000;
      case 'h':
        return value * 60 * 60 * 1000;
      default:
        return 0;
    }
  }

  /**
   * Handle a firing alert.
   */
  private handleFiringAlert(alert: Alert): void {
    const existing = this.alerts.get(alert.ruleName);

    if (!existing || existing.state !== 'firing') {
      this.alerts.set(alert.ruleName, alert);
      this.emitEvent('alert_firing', { alert });

      logger.warn(
        { ruleName: alert.ruleName, severity: alert.severity },
        'Alert firing'
      );
    } else {
      // Update existing alert
      existing.value = alert.value;
      existing.lastEvaluated = alert.lastEvaluated;
    }

    // Clear pending
    this.pendingAlerts.delete(alert.ruleName);
  }

  /**
   * Handle a resolved alert.
   */
  private handleResolvedAlert(ruleName: string): void {
    const existing = this.alerts.get(ruleName);

    if (existing && existing.state === 'firing') {
      existing.state = 'resolved';
      existing.endsAt = new Date().toISOString();

      this.emitEvent('alert_resolved', { alert: existing });

      logger.info({ ruleName }, 'Alert resolved');
    }

    // Clear pending
    this.pendingAlerts.delete(ruleName);
  }

  /**
   * Get all active alerts.
   */
  getAlerts(): Alert[] {
    return Array.from(this.alerts.values());
  }

  /**
   * Get firing alerts.
   */
  getFiringAlerts(): Alert[] {
    return this.getAlerts().filter(a => a.state === 'firing');
  }

  /**
   * Get alerts by severity.
   */
  getAlertsBySeverity(severity: AlertSeverity): Alert[] {
    return this.getAlerts().filter(a => a.severity === severity && a.state === 'firing');
  }

  /**
   * Get alert summary.
   */
  getSummary(): AlertSummary {
    const alerts = this.getAlerts();

    return {
      total: alerts.length,
      firing: alerts.filter(a => a.state === 'firing').length,
      pending: this.pendingAlerts.size,
      resolved: alerts.filter(a => a.state === 'resolved').length,
      bySeverity: {
        info: alerts.filter(a => a.severity === 'info' && a.state === 'firing').length,
        warning: alerts.filter(a => a.severity === 'warning' && a.state === 'firing').length,
        critical: alerts.filter(a => a.severity === 'critical' && a.state === 'firing').length,
      },
    };
  }

  /**
   * Subscribe to events.
   */
  on(eventType: EventType, handler: EventHandler): void {
    this.eventEmitter.on(eventType, handler);
  }

  /**
   * Unsubscribe from events.
   */
  off(eventType: EventType, handler: EventHandler): void {
    this.eventEmitter.off(eventType, handler);
  }

  /**
   * Emit an event.
   */
  private emitEvent(eventType: EventType, data: Record<string, unknown>): void {
    this.eventEmitter.emit({
      type: eventType,
      source: 'alert_checker',
      data,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Silence an alert.
   */
  silenceAlert(ruleName: string, durationMs: number): boolean {
    const alert = this.alerts.get(ruleName);
    if (!alert) return false;

    // In production: Store silence with expiration
    logger.info({ ruleName, durationMs }, 'Alert silenced');
    return true;
  }

  /**
   * Acknowledge an alert.
   */
  acknowledgeAlert(ruleName: string, acknowledgedBy: string): boolean {
    const alert = this.alerts.get(ruleName);
    if (!alert) return false;

    alert.annotations = {
      ...alert.annotations,
      acknowledgedBy,
      acknowledgedAt: new Date().toISOString(),
    };

    logger.info({ ruleName, acknowledgedBy }, 'Alert acknowledged');
    return true;
  }

  /**
   * Clear all alerts.
   */
  clearAlerts(): void {
    this.alerts.clear();
    this.pendingAlerts.clear();
  }

  /**
   * Reset checker state.
   */
  reset(): void {
    this.rules.clear();
    this.alerts.clear();
    this.pendingAlerts.clear();
    this.idCounter = 0;
  }
}

// Singleton instance
let alertCheckerInstance: AlertChecker | null = null;

/**
 * Get AlertChecker singleton.
 */
export function getAlertChecker(): AlertChecker {
  if (!alertCheckerInstance) {
    alertCheckerInstance = new AlertChecker();
  }
  return alertCheckerInstance;
}

/**
 * Create a new AlertChecker (for testing).
 */
export function createAlertChecker(): AlertChecker {
  return new AlertChecker();
}
