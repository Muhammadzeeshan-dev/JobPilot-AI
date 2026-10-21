import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, jobSources, applications } from '../src/lib/db/schema.ts';

test('Schema: jobs table has nullable published_at and non-null source_job_id', () => {
  // publishedAt must be nullable (notNotNull is false/undefined)
  assert.equal(jobs.publishedAt.notNull, false);

  // sourceJobId must be strictly non-null to prevent unique constraint bypass
  assert.equal(jobs.sourceJobId.notNull, true);

  // contentHash must be non-null and indexed
  assert.equal(jobs.contentHash.notNull, true);

  // lifecycle fields
  assert.equal(jobs.lastSeenAt.notNull, true);
  assert.equal(jobs.isActive.notNull, true);
  assert.equal(jobs.closedAt.notNull, false);
});

test('Schema: job_sources table includes polling telemetry fields', () => {
  assert.ok(jobSources.pollIntervalMinutes);
  assert.equal(jobSources.pollIntervalMinutes.notNull, true);
  assert.ok(jobSources.lastPolledAt);
  assert.equal(jobSources.lastPolledAt.notNull, false);
  assert.ok(jobSources.errorCount);
  assert.equal(jobSources.errorCount.notNull, true);
});

test('Schema: applications table enforces human review policy', () => {
  assert.ok(applications.requiresHumanReview);
  assert.equal(applications.requiresHumanReview.notNull, true);
});
