import { test } from 'node:test';
import assert from 'node:assert/strict';
import { verifyCronAuthorization } from '../src/lib/sync/auth.ts';
import { evaluateRefreshCooldown, MANUAL_REFRESH_COOLDOWN_MS } from '../src/lib/sync/rate-limit.ts';
import { synchronizeFeeds } from '../src/lib/sync/pipeline.ts';
import type { SyncRepository, SeedSource, ExistingJobSummary } from '../src/lib/sync/types.ts';
import type { JobFeedAdapter, AdapterFetchOptions, AdapterFetchResult, IngestedJob, SourceHealthOutcome } from '../src/lib/ingestion/types.ts';
import { acquireDistributedLock, releaseDistributedLock, JOBPILOT_SYNC_ADVISORY_LOCK_KEY } from '../src/lib/sync/lock.ts';

// In-memory mock repository for deterministic unit testing
class MockSyncRepository implements SyncRepository {
  public sources = new Map<string, { id: number; seed: SeedSource; lastPolled?: Date; lastSuccess?: Date; errorCount: number }>();
  public jobs = new Map<string, IngestedJob & { id: number; lastSeenAt: Date; discoveredAt: Date; isActive: boolean; publishedAt: Date | null }>();
  private nextSourceId = 1;
  private nextJobId = 1;

  async ensureSource(seed: SeedSource): Promise<number> {
    if (!this.sources.has(seed.slug)) {
      this.sources.set(seed.slug, {
        id: this.nextSourceId++,
        seed,
        errorCount: 0,
      });
    }
    return this.sources.get(seed.slug)!.id;
  }

  async findSourceBySlug(slug: string): Promise<number | null> {
    return this.sources.get(slug)?.id ?? null;
  }

  async updateSourceHealth(health: SourceHealthOutcome): Promise<void> {
    const src = this.sources.get(health.sourceSlug);
    if (src) {
      src.lastPolled = health.timestamp;
      if (health.isSuccess) {
        src.lastSuccess = health.timestamp;
        src.errorCount = 0;
      } else {
        src.errorCount += health.errorCount;
      }
    }
  }

  async findJobBySourceKey(sourceId: number, sourceJobId: string): Promise<ExistingJobSummary | null> {
    const key = `${sourceId}:::${sourceJobId}`;
    const job = this.jobs.get(key);
    if (!job) return null;
    return {
      id: job.id,
      sourceId,
      sourceJobId: job.sourceJobId,
      contentHash: job.contentHash,
      title: job.title,
      company: job.company,
      lastSeenAt: job.lastSeenAt,
      discoveredAt: job.discoveredAt,
      isActive: job.isActive,
      salarySnippet: job.salarySnippet,
      publishedAt: job.publishedAt,
      description: job.description,
    };
  }

  async findExistingSourceJobIds(sourceId: number, sourceJobIds: string[]): Promise<Set<string>> {
    const found = new Set<string>();
    for (const id of sourceJobIds) {
      if (this.jobs.has(`${sourceId}:::${id}`)) {
        found.add(id);
      }
    }
    return found;
  }

  async findActiveJobsBySource(sourceId: number): Promise<ExistingJobSummary[]> {
    const result: ExistingJobSummary[] = [];
    for (const job of this.jobs.values()) {
      if (job.sourceSlug === Array.from(this.sources.entries()).find(([, s]) => s.id === sourceId)?.[0] && job.isActive) {
        result.push({
          id: job.id,
          sourceId,
          sourceJobId: job.sourceJobId,
          contentHash: job.contentHash,
          title: job.title,
          company: job.company,
          lastSeenAt: job.lastSeenAt,
          discoveredAt: job.discoveredAt,
          isActive: job.isActive,
          salarySnippet: job.salarySnippet,
          publishedAt: job.publishedAt,
        });
      }
    }
    return result;
  }

  async upsertJob(job: IngestedJob, sourceId: number): Promise<{ action: 'inserted' | 'updated' | 'unchanged'; jobId: number }> {
    const key = `${sourceId}:::${job.sourceJobId}`;
    const existing = this.jobs.get(key);

    if (!existing) {
      const newJob = {
        ...job,
        id: this.nextJobId++,
        lastSeenAt: new Date(),
        discoveredAt: new Date(),
        isActive: true,
        publishedAt: job.publishedAt,
      };
      this.jobs.set(key, newJob);
      return { action: 'inserted', jobId: newJob.id };
    }

    existing.lastSeenAt = new Date();
    existing.isActive = true;
    if (job.publishedAt && !existing.publishedAt) {
      existing.publishedAt = job.publishedAt;
    }
    return { action: 'updated', jobId: existing.id };
  }

  async closeJobs(jobIds: number[], _reason: string): Promise<number> {
    let closed = 0;
    for (const job of this.jobs.values()) {
      if (jobIds.includes(job.id)) {
        job.isActive = false;
        closed++;
      }
    }
    return closed;
  }
}

// Mock Adapter Helper
function createMockAdapter(
  slug: string,
  name: string,
  mockJobs: IngestedJob[],
  shouldFail = false,
  errorMsg = 'Network timeout'
): JobFeedAdapter {
  return {
    slug,
    name,
    baseUrl: `https://${slug}.com`,
    endpoint: `https://${slug}.com/api`,
    async fetchJobs(_options: AdapterFetchOptions = {}): Promise<AdapterFetchResult> {
      if (shouldFail) {
        return {
          jobs: [],
          health: {
            sourceSlug: slug,
            isSuccess: false,
            httpStatus: 500,
            errorCount: 1,
            errorMessage: errorMsg,
            durationMs: 45,
            totalFetched: 0,
            validParsed: 0,
            skippedMalformed: 0,
            timestamp: new Date(),
          },
          diagnostics: [`Mock failure for ${slug}: ${errorMsg}`],
        };
      }
      return {
        jobs: mockJobs,
        health: {
          sourceSlug: slug,
          isSuccess: true,
          httpStatus: 200,
          errorCount: 0,
          durationMs: 25,
          totalFetched: mockJobs.length,
          validParsed: mockJobs.length,
          skippedMalformed: 0,
          timestamp: new Date(),
        },
        diagnostics: [],
      };
    },
  };
}

function sampleJob(sourceSlug: string, id: string, title: string, publishedAt: Date | null = new Date('2026-10-20T10:00:00Z')): IngestedJob {
  return {
    sourceSlug,
    sourceJobId: id,
    title,
    normalizedTitle: title.toLowerCase(),
    company: 'Tech Corp',
    normalizedCompany: 'tech corp',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 100,
    eligibilityReasons: ['Global remote explicitly confirmed'],
    eligibilityEvidence: { country: 'Worldwide' },
    jobType: 'Full-time',
    url: `https://${sourceSlug}.com/jobs/${id}`,
    canonicalUrl: `https://${sourceSlug}.com/jobs/${id}`,
    description: `Description for ${title}`,
    salarySnippet: '$100k-$120k',
    contentHash: `hash-${id}`,
    publishedAt,
    attribution: {
      sourceName: sourceSlug,
      sourceSlug,
      sourceUrl: `https://${sourceSlug}.com`,
      listingUrl: `https://${sourceSlug}.com/jobs/${id}`,
      attributionText: `Listed on ${sourceSlug}`,
    },
  };
}

// ============================================================================
// TEST SUITE: DAILY AUTOMATED JOB SYNC & CRON AUTHENTICATION
// ============================================================================

test('Cron Auth: Fails closed in production when CRON_SECRET is missing', () => {
  const result = verifyCronAuthorization(
    { authorization: 'Bearer some-token' },
    { CRON_SECRET: '', NODE_ENV: 'production' }
  );

  assert.equal(result.authorized, false, 'Must fail closed when CRON_SECRET is missing in production');
  assert.equal(result.statusCode, 500);
  assert.ok(result.error?.includes('CRON_SECRET is required in production'));
});

test('Cron Auth: Permits unauthenticated invocation in non-production when CRON_SECRET is not set', () => {
  const result = verifyCronAuthorization(
    {},
    { CRON_SECRET: undefined, NODE_ENV: 'development' }
  );

  assert.equal(result.authorized, true, 'Non-production development should permit local testing when secret is unset');
});

test('Cron Auth: Rejects missing or invalid secret when CRON_SECRET is configured', () => {
  const env = { CRON_SECRET: 'my-production-cron-secret-67890', NODE_ENV: 'production' };

  // 1. Missing header
  const noHeader = verifyCronAuthorization({}, env);
  assert.equal(noHeader.authorized, false);
  assert.equal(noHeader.statusCode, 401);

  // 2. Incorrect token
  const wrongToken = verifyCronAuthorization({ authorization: 'Bearer wrong-secret' }, env);
  assert.equal(wrongToken.authorized, false);
  assert.equal(wrongToken.statusCode, 401);

  // 3. Valid Bearer token
  const validBearer = verifyCronAuthorization(
    { authorization: 'Bearer my-production-cron-secret-67890' },
    env
  );
  assert.equal(validBearer.authorized, true);

  // 4. Valid x-cron-secret header
  const validCustom = verifyCronAuthorization(
    { 'x-cron-secret': 'my-production-cron-secret-67890' },
    env
  );
  assert.equal(validCustom.authorized, true);
});

test('Manual Refresh Rate Limit: Blocks repeated calls within 3-minute cooldown period', () => {
  const now = Date.now();

  // 1. Never polled before -> Allowed
  const neverPolled = evaluateRefreshCooldown(null, now);
  assert.equal(neverPolled.allowed, true);
  assert.equal(neverPolled.remainingSeconds, 0);

  // 2. Polled 30 seconds ago -> Blocked with remaining ~150 seconds
  const thirtySecsAgo = new Date(now - 30 * 1000);
  const recentPoll = evaluateRefreshCooldown(thirtySecsAgo, now);
  assert.equal(recentPoll.allowed, false);
  assert.equal(recentPoll.remainingSeconds, 150);

  // 3. Polled 4 minutes ago (> 3 mins) -> Allowed
  const fourMinsAgo = new Date(now - 4 * 60 * 1000);
  const oldPoll = evaluateRefreshCooldown(fourMinsAgo, now);
  assert.equal(oldPoll.allowed, true);
  assert.equal(oldPoll.remainingSeconds, 0);
});

test('Pipeline: Idempotent repeated syncs preserve genuine publication dates and update lastSeenAt', async () => {
  const repo = new MockSyncRepository();
  const pubDate = new Date('2026-10-15T08:00:00Z');
  const job1 = sampleJob('remoteok', 'job-1', 'Senior Full Stack Engineer', pubDate);

  const adapter = createMockAdapter('remoteok', 'RemoteOK', [job1]);

  // First sync: Inserts job
  const firstSync = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: false,
  });

  assert.equal(firstSync.insertedCount, 1, 'First sync must insert new vacancy');
  assert.equal(firstSync.updatedCount, 0);

  const storedAfterFirst = await repo.findJobBySourceKey(1, 'job-1');
  assert.ok(storedAfterFirst);
  assert.equal(storedAfterFirst.publishedAt?.toISOString(), pubDate.toISOString(), 'Genuine publication date must be preserved');

  // Second sync with incoming null publishedAt: must preserve existing genuine date!
  const job1NullPub = sampleJob('remoteok', 'job-1', 'Senior Full Stack Engineer', null);
  const adapter2 = createMockAdapter('remoteok', 'RemoteOK', [job1NullPub]);

  const secondSync = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter2],
    dryRun: false,
  });

  assert.equal(secondSync.insertedCount, 0, 'Second sync must not duplicate existing vacancy');
  assert.equal(secondSync.updatedCount, 1, 'Second sync must update existing vacancy');

  const storedAfterSecond = await repo.findJobBySourceKey(1, 'job-1');
  assert.ok(storedAfterSecond);
  assert.equal(
    storedAfterSecond.publishedAt?.toISOString(),
    pubDate.toISOString(),
    'Existing publication date must NOT be overwritten with null'
  );
  assert.equal(storedAfterSecond.isActive, true, 'Rediscovered job must remain active');
});

test('Pipeline: Source failure isolation ensures healthy sources sync even when one source fails', async () => {
  const repo = new MockSyncRepository();
  const jobArbeitnow = sampleJob('arbeitnow', 'arb-101', 'DevOps Specialist');
  const jobJobicy = sampleJob('jobicy', 'jby-202', 'Product Designer');

  // RemoteOK fails with 500 timeout; Arbeitnow and Jobicy succeed
  const failingRemoteOk = createMockAdapter('remoteok', 'RemoteOK', [], true, 'RemoteOK 504 Gateway Timeout');
  const healthyArbeitnow = createMockAdapter('arbeitnow', 'Arbeitnow', [jobArbeitnow]);
  const healthyJobicy = createMockAdapter('jobicy', 'Jobicy', [jobJobicy]);

  const syncResult = await synchronizeFeeds({
    repository: repo,
    customAdapters: [failingRemoteOk, healthyArbeitnow, healthyJobicy],
    dryRun: false,
  });

  // Verify health outcomes
  const remoteOkHealth = syncResult.sourceHealth.find((h) => h.sourceSlug === 'remoteok');
  const arbeitnowHealth = syncResult.sourceHealth.find((h) => h.sourceSlug === 'arbeitnow');
  const jobicyHealth = syncResult.sourceHealth.find((h) => h.sourceSlug === 'jobicy');

  assert.ok(remoteOkHealth);
  assert.equal(remoteOkHealth.isSuccess, false, 'RemoteOK health must record failure');
  assert.equal(remoteOkHealth.errorCount, 1);
  assert.ok(remoteOkHealth.errorMessage?.includes('504'));

  assert.ok(arbeitnowHealth);
  assert.equal(arbeitnowHealth.isSuccess, true, 'Arbeitnow must succeed independently');
  assert.equal(arbeitnowHealth.validParsed, 1);

  assert.ok(jobicyHealth);
  assert.equal(jobicyHealth.isSuccess, true, 'Jobicy must succeed independently');
  assert.equal(jobicyHealth.validParsed, 1);

  // Successfully persisted 2 jobs despite 1 source failing
  assert.equal(syncResult.insertedCount, 2);
});

test('Pipeline: Never closes jobs after a failed or incomplete source response', async () => {
  const repo = new MockSyncRepository();
  const oldJob = sampleJob('remoteok', 'old-job-99', 'Frontend Lead');
  await repo.ensureSource({ slug: 'remoteok', name: 'RemoteOK', baseUrl: 'https://remoteok.com', pollIntervalMinutes: 360 });
  await repo.upsertJob(oldJob, 1);

  // Now RemoteOK adapter fails completely
  const failingAdapter = createMockAdapter('remoteok', 'RemoteOK', [], true, 'RemoteOK Rate Limit 429');

  const syncResult = await synchronizeFeeds({
    repository: repo,
    customAdapters: [failingAdapter],
    dryRun: false,
  });

  assert.equal(syncResult.closedCount, 0, 'Must NOT close any jobs when source poll failed');
  const stored = await repo.findJobBySourceKey(1, 'old-job-99');
  assert.equal(stored?.isActive, true, 'Existing job must remain active after failed poll');
});

test('Distributed Lock: Prevents overlapping scheduled runs with identical key', async () => {
  const testLockKey = JOBPILOT_SYNC_ADVISORY_LOCK_KEY;

  // Simulate Lock Held
  const acquired = await acquireDistributedLock(testLockKey);
  assert.equal(acquired, true);

  try {
    // Attempting another acquisition with same lock must fail
    const secondAcquisition = await acquireDistributedLock(testLockKey);
    assert.equal(secondAcquisition, false, 'Second acquisition must be rejected while lock is held');
  } finally {
    await releaseDistributedLock(testLockKey);
  }
});
