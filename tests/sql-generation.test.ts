import test from 'node:test';
import assert from 'node:assert/strict';
import { drizzle } from 'drizzle-orm/neon-http';
import { sql } from 'drizzle-orm';
import * as schema from '../src/lib/db/schema.ts';

test('Drizzle SQL: jobs upsert query generates valid PostgreSQL ON CONFLICT statement matching unique index', () => {
  const fakeClient = (async () => []) as any;
  const db = drizzle(fakeClient, { schema });

  const query = db
    .insert(schema.jobs)
    .values({
      sourceId: 1,
      sourceJobId: 'rok-100',
      title: 'Platform Engineer',
      normalizedTitle: 'platform engineer',
      company: 'Acme',
      normalizedCompany: 'acme',
      location: 'Remote',
      isRemote: true,
      eligibilityStatus: 'likely',
      eligibilityConfidence: 75,
      eligibilityReasons: '[]',
      eligibilityEvidence: '{}',
      jobType: 'Full-time',
      url: 'https://remoteok.com/jobs/100',
      canonicalUrl: 'https://remoteok.com/jobs/100',
      description: 'Job description text',
      salarySnippet: '$120k',
      contentHash: 'hash100',
      publishedAt: new Date('2026-10-20T00:00:00Z'),
    })
    .onConflictDoUpdate({
      target: [schema.jobs.sourceId, schema.jobs.sourceJobId],
      set: {
        lastSeenAt: sql`now()`,
        isActive: true,
        closedAt: null,
        url: sql`excluded.url`,
        canonicalUrl: sql`excluded.canonical_url`,
        salarySnippet: sql`COALESCE(excluded.salary_snippet, ${schema.jobs.salarySnippet})`,
        description: sql`COALESCE(excluded.description, ${schema.jobs.description})`,
        publishedAt: sql`COALESCE(excluded.published_at, ${schema.jobs.publishedAt})`,
        eligibilityStatus: sql`excluded.eligibility_status`,
        eligibilityConfidence: sql`excluded.eligibility_confidence`,
        eligibilityReasons: sql`excluded.eligibility_reasons`,
        eligibilityEvidence: sql`excluded.eligibility_evidence`,
        updatedAt: sql`now()`,
      },
    })
    .returning({
      id: schema.jobs.id,
      isInserted: sql<boolean>`(xmax = 0)`,
    });

  const sqlObj = query.toSQL();

  // 1. Verify target columns in ON CONFLICT clause
  assert.ok(
    sqlObj.sql.includes('on conflict ("source_id","source_job_id") do update set'),
    `SQL must target ("source_id","source_job_id"): got ${sqlObj.sql}`
  );

  // 2. Verify COALESCE protects salary_snippet, description, and published_at
  assert.ok(
    sqlObj.sql.includes('COALESCE(excluded.salary_snippet, "jobs"."salary_snippet")'),
    `COALESCE for salary_snippet expected: got ${sqlObj.sql}`
  );
  assert.ok(
    sqlObj.sql.includes('COALESCE(excluded.description, "jobs"."description")'),
    `COALESCE for description expected: got ${sqlObj.sql}`
  );
  assert.ok(
    sqlObj.sql.includes('COALESCE(excluded.published_at, "jobs"."published_at")'),
    `COALESCE for published_at expected: got ${sqlObj.sql}`
  );

  // 3. Verify last_seen_at is updated with now()
  assert.ok(
    sqlObj.sql.includes('"last_seen_at" = now()'),
    `last_seen_at = now() expected: got ${sqlObj.sql}`
  );

  // 4. Verify isActive is reset to true and closed_at is set to null
  assert.ok(
    sqlObj.sql.includes('"is_active" = $'),
    `is_active parameter expected: got ${sqlObj.sql}`
  );
  assert.ok(
    sqlObj.sql.includes('"closed_at" = $'),
    `closed_at parameter expected: got ${sqlObj.sql}`
  );

  // 5. Verify returning clause
  assert.ok(
    sqlObj.sql.includes('returning "id"'),
    `returning "id" expected: got ${sqlObj.sql}`
  );
});

test('Drizzle SQL: jobSources upsert targets unique slug constraint', () => {
  const fakeClient = (async () => []) as any;
  const db = drizzle(fakeClient, { schema });

  const query = db
    .insert(schema.jobSources)
    .values({
      name: 'RemoteOK',
      slug: 'remoteok',
      baseUrl: 'https://remoteok.com',
      feedUrl: 'https://remoteok.com/api',
      pollIntervalMinutes: 240,
    })
    .onConflictDoUpdate({
      target: [schema.jobSources.slug],
      set: {
        name: 'RemoteOK',
        baseUrl: 'https://remoteok.com',
        feedUrl: 'https://remoteok.com/api',
        pollIntervalMinutes: 240,
        updatedAt: sql`now()`,
      },
    })
    .returning({ id: schema.jobSources.id });

  const sqlObj = query.toSQL();

  assert.ok(
    sqlObj.sql.includes('on conflict ("slug") do update set'),
    `SQL must target ("slug"): got ${sqlObj.sql}`
  );
  assert.ok(
    sqlObj.sql.includes('returning "id"'),
    `returning "id" expected: got ${sqlObj.sql}`
  );
});
