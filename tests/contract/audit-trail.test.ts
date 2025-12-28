/**
 * Contract Test: GET /api/audit/workflows/{id}
 *
 * T078: Validates audit trail API response against OpenAPI schema.
 */

import { describe, it, expect, beforeEach } from 'vitest';

/** Audit Event Type */
type AuditEventType =
  | 'workflow_created'
  | 'workflow_started'
  | 'workflow_paused'
  | 'workflow_resumed'
  | 'workflow_completed'
  | 'workflow_failed'
  | 'workflow_aborted'
  | 'task_started'
  | 'task_completed'
  | 'task_failed'
  | 'approval_requested'
  | 'approval_granted'
  | 'approval_rejected';

/** Audit Event */
interface AuditEvent {
  timestamp: string;
  type: AuditEventType;
  actor: string;
  details?: Record<string, unknown>;
}

/** Audit Trail Response */
interface AuditTrail {
  workflowId: string;
  events: AuditEvent[];
}

/** Valid audit event types per OpenAPI spec */
const VALID_EVENT_TYPES: AuditEventType[] = [
  'workflow_created',
  'workflow_started',
  'workflow_paused',
  'workflow_resumed',
  'workflow_completed',
  'workflow_failed',
  'workflow_aborted',
  'task_started',
  'task_completed',
  'task_failed',
  'approval_requested',
  'approval_granted',
  'approval_rejected',
];

/**
 * Validate audit trail structure against schema.
 */
function validateAuditTrail(trail: unknown): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (typeof trail !== 'object' || trail === null) {
    return { valid: false, errors: ['Audit trail must be an object'] };
  }

  const t = trail as Record<string, unknown>;

  // Required: workflowId
  if (typeof t.workflowId !== 'string') {
    errors.push('workflowId must be a string');
  } else if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(t.workflowId)) {
    errors.push('workflowId must be a valid UUID v4');
  }

  // Required: events array
  if (!Array.isArray(t.events)) {
    errors.push('events must be an array');
  } else {
    (t.events as unknown[]).forEach((event, index) => {
      const eventErrors = validateAuditEvent(event, index);
      errors.push(...eventErrors);
    });
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Validate a single audit event.
 */
function validateAuditEvent(event: unknown, index: number): string[] {
  const errors: string[] = [];
  const prefix = `events[${index}]`;

  if (typeof event !== 'object' || event === null) {
    return [`${prefix} must be an object`];
  }

  const e = event as Record<string, unknown>;

  // Required: timestamp (ISO 8601)
  if (typeof e.timestamp !== 'string') {
    errors.push(`${prefix}.timestamp must be a string`);
  } else if (isNaN(Date.parse(e.timestamp))) {
    errors.push(`${prefix}.timestamp must be a valid ISO 8601 date-time`);
  }

  // Required: type
  if (typeof e.type !== 'string') {
    errors.push(`${prefix}.type must be a string`);
  } else if (!VALID_EVENT_TYPES.includes(e.type as AuditEventType)) {
    errors.push(`${prefix}.type must be one of: ${VALID_EVENT_TYPES.join(', ')}`);
  }

  // Required: actor
  if (typeof e.actor !== 'string') {
    errors.push(`${prefix}.actor must be a string`);
  }

  // Optional: details (must be object if present)
  if (e.details !== undefined && (typeof e.details !== 'object' || e.details === null)) {
    errors.push(`${prefix}.details must be an object if provided`);
  }

  return errors;
}

describe('Audit Trail Contract Tests (T078)', () => {
  let validWorkflowId: string;

  beforeEach(() => {
    validWorkflowId = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
  });

  describe('AuditTrail Response Schema', () => {
    it('should accept valid audit trail with all event types', () => {
      const trail: AuditTrail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            type: 'workflow_created',
            actor: 'user@example.com',
            details: { name: 'deploy-prod' },
          },
          {
            timestamp: '2025-12-25T10:01:00.000Z',
            type: 'workflow_started',
            actor: 'orchestrator',
          },
          {
            timestamp: '2025-12-25T10:02:00.000Z',
            type: 'task_started',
            actor: 'builder',
            details: { taskId: 'task-123', taskType: 'build_image' },
          },
          {
            timestamp: '2025-12-25T10:05:00.000Z',
            type: 'task_completed',
            actor: 'builder',
            details: { taskId: 'task-123', durationMs: 180000 },
          },
          {
            timestamp: '2025-12-25T10:06:00.000Z',
            type: 'approval_requested',
            actor: 'orchestrator',
            details: { gateType: 'production_deploy' },
          },
          {
            timestamp: '2025-12-25T10:10:00.000Z',
            type: 'approval_granted',
            actor: 'admin@example.com',
            details: { comments: 'Approved for production' },
          },
          {
            timestamp: '2025-12-25T10:15:00.000Z',
            type: 'workflow_completed',
            actor: 'orchestrator',
            details: { totalTasks: 5, durationMs: 900000 },
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(true);
      expect(result.errors).toEqual([]);
    });

    it('should accept minimal valid audit trail', () => {
      const trail: AuditTrail = {
        workflowId: validWorkflowId,
        events: [],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(true);
    });

    it('should reject audit trail without workflowId', () => {
      const trail = {
        events: [],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('workflowId must be a string');
    });

    it('should reject audit trail with invalid UUID', () => {
      const trail = {
        workflowId: 'not-a-uuid',
        events: [],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('workflowId must be a valid UUID v4');
    });

    it('should reject audit trail without events array', () => {
      const trail = {
        workflowId: validWorkflowId,
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('events must be an array');
    });
  });

  describe('AuditEvent Schema', () => {
    it('should reject event without timestamp', () => {
      const trail = {
        workflowId: validWorkflowId,
        events: [
          {
            type: 'workflow_created',
            actor: 'user@example.com',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('events[0].timestamp must be a string');
    });

    it('should reject event with invalid timestamp', () => {
      const trail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: 'not-a-date',
            type: 'workflow_created',
            actor: 'user@example.com',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('events[0].timestamp must be a valid ISO 8601 date-time');
    });

    it('should reject event without type', () => {
      const trail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            actor: 'user@example.com',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('events[0].type must be a string');
    });

    it('should reject event with invalid type', () => {
      const trail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            type: 'invalid_type',
            actor: 'user@example.com',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors.some(e => e.includes('events[0].type must be one of'))).toBe(true);
    });

    it('should reject event without actor', () => {
      const trail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            type: 'workflow_created',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('events[0].actor must be a string');
    });

    it('should accept event with optional details', () => {
      const trail: AuditTrail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            type: 'workflow_created',
            actor: 'user@example.com',
            details: {
              workflowName: 'deploy-prod',
              environment: 'production',
              initiatedBy: 'user@example.com',
            },
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(true);
    });

    it('should reject event with invalid details type', () => {
      const trail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            type: 'workflow_created',
            actor: 'user@example.com',
            details: 'not-an-object',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(false);
      expect(result.errors).toContain('events[0].details must be an object if provided');
    });
  });

  describe('Event Types Coverage', () => {
    VALID_EVENT_TYPES.forEach((eventType) => {
      it(`should accept event type: ${eventType}`, () => {
        const trail: AuditTrail = {
          workflowId: validWorkflowId,
          events: [
            {
              timestamp: '2025-12-25T10:00:00.000Z',
              type: eventType,
              actor: 'system',
            },
          ],
        };

        const result = validateAuditTrail(trail);
        expect(result.valid).toBe(true);
      });
    });
  });

  describe('Chronological Ordering', () => {
    it('should accept events in chronological order', () => {
      const trail: AuditTrail = {
        workflowId: validWorkflowId,
        events: [
          {
            timestamp: '2025-12-25T10:00:00.000Z',
            type: 'workflow_created',
            actor: 'user@example.com',
          },
          {
            timestamp: '2025-12-25T10:01:00.000Z',
            type: 'workflow_started',
            actor: 'orchestrator',
          },
          {
            timestamp: '2025-12-25T10:02:00.000Z',
            type: 'task_started',
            actor: 'builder',
          },
        ],
      };

      const result = validateAuditTrail(trail);
      expect(result.valid).toBe(true);

      // Verify chronological order
      const events = trail.events;
      for (let i = 1; i < events.length; i++) {
        const prevTime = new Date(events[i - 1].timestamp).getTime();
        const currTime = new Date(events[i].timestamp).getTime();
        expect(currTime).toBeGreaterThanOrEqual(prevTime);
      }
    });
  });
});
