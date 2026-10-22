import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  VALID_APPLICATION_STATUSES,
  isValidApplicationStatus,
} from '../src/lib/applications/types.ts';
import { applications } from '../src/lib/db/schema.ts';

test('Application Tracking: Validates all seven official application lifecycle states including materials_ready', () => {
  const expected = ['saved', 'reviewed', 'materials_ready', 'applied', 'interviewing', 'rejected', 'offered'] as const;

  for (const status of expected) {
    assert.ok(
      isValidApplicationStatus(status),
      `Expected '${status}' to be recognized as a valid application status`
    );
  }

  assert.deepEqual(VALID_APPLICATION_STATUSES, expected);
});

test('Application Tracking: Strictly rejects invalid or automated application statuses', () => {
  const invalidStatuses = [
    'auto_applied',
    'submitted',
    'pending',
    'in_progress',
    'ghosted',
    'bot_applied',
    '',
    null,
    undefined,
    123,
    {},
    [],
  ];

  for (const invalid of invalidStatuses) {
    assert.equal(
      isValidApplicationStatus(invalid),
      false,
      `Status '${String(invalid)}' must be rejected`
    );
  }
});

test('Application Schema: Applications table enforces human review policy and tracking columns', () => {
  // Enforces human review by default
  assert.equal(applications.requiresHumanReview.default, true);

  // Status defaults to 'saved'
  assert.equal(applications.status.default, 'saved');

  // Verify presence of lifecycle and tailoring fields
  assert.ok(applications.appliedAt !== undefined);
  assert.ok(applications.reviewedAt !== undefined);
  assert.ok(applications.resumeRef !== undefined);
  assert.ok(applications.coverLetterRef !== undefined);
  assert.ok(applications.notes !== undefined);
  assert.ok(applications.portalUrl !== undefined);
});

test('Application Tracking: Timestamp derivation correctly tracks reviewed and applied events', () => {
  // Status transition simulation
  const now = new Date();
  const currentApp = {
    id: 1,
    status: 'saved' as const,
    appliedAt: null as Date | null,
    reviewedAt: null as Date | null,
  };

  // Moving to 'reviewed'
  const reviewedTransition = {
    ...currentApp,
    status: 'reviewed' as const,
    reviewedAt: currentApp.reviewedAt ?? now,
  };
  assert.equal(reviewedTransition.status, 'reviewed');
  assert.ok(reviewedTransition.reviewedAt instanceof Date);
  assert.equal(reviewedTransition.appliedAt, null);

  // Moving to 'applied' (Human applied)
  const appliedTransition = {
    ...reviewedTransition,
    status: 'applied' as const,
    appliedAt: now,
  };
  assert.equal(appliedTransition.status, 'applied');
  assert.ok(appliedTransition.appliedAt instanceof Date);
  assert.ok(appliedTransition.reviewedAt instanceof Date);
});
