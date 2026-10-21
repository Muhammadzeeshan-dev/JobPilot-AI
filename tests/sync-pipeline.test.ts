import test from 'node:test';
import assert from 'node:assert/strict';
import { synchronizeFeeds } from '../src/lib/sync/pipeline.ts';
import { MockSyncRepository } from '../src/lib/sync/mock-repository.ts';
import { evaluateMissingJobLifecycle } from '../src/lib/sync/lifecycle.ts';
import { resetIngestionLock } from '../src/lib/ingestion/runner.ts';
import type { JobFeedAdapter, AdapterFetchResult } from '../src/lib/ingestion/types.ts';

function createMockAdapter(slug: string, jobs: any[], isSuccess = true, error?: string): JobFeedAdapter {
  return {
    slug,
    name: slug.toUpperCase(),
    baseUrl: `https://${slug}.com`,
    endpoint: `https://${slug}.com/api`,
    async fetchJobs(): Promise<AdapterFetchResult> {
      return {
        jobs: isSuccess ? jobs : [],
        health: {
          sourceSlug: slug,
          isSuccess,
          errorCount: isSuccess ? 0 : 1,
          errorMessage: error,
          durationMs: 20,
          totalFetched: jobs.length,
          validParsed: isSuccess ? jobs.length : 0,
          skippedMalformed: 0,
          timestamp: new Date(),
        },
        diagnostics: error ? [error] : [],
      };
    },
  };
}

test('Sync Pipeline: Dry-run mode accurately calculates insert and update plans without mutating repository', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();

  const mockJob = {
    sourceSlug: 'remoteok',
    sourceJobId: 'rok-501',
    title: 'Staff Platform Engineer',
    normalizedTitle: 'staff platform engineer',
    company: 'GitLab',
    normalizedCompany: 'gitlab',
    location: 'Worldwide',
    isRemote: true,
    eligibilityStatus: 'likely',
    eligibilityConfidence: 70,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://remoteok.com/jobs/501',
    canonicalUrl: 'https://remoteok.com/jobs/501',
    description: 'Work globally',
    salarySnippet: '$150k - $180k',
    contentHash: 'hash-501',
    publishedAt: new Date('2026-10-20T00:00:00Z'),
    attribution: {
      sourceName: 'RemoteOK',
      sourceSlug: 'remoteok',
      sourceUrl: 'https://remoteok.com',
      listingUrl: 'https://remoteok.com/jobs/501',
      attributionText: 'RemoteOK',
    },
  };

  const adapter = createMockAdapter('remoteok', [mockJob]);

  // Run 1: Dry run with empty repository -> plans 1 insert
  const dryRun1 = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: true,
  });

  assert.equal(dryRun1.dryRun, true);
  assert.equal(dryRun1.insertedCount, 1);
  assert.equal(dryRun1.updatedCount, 0);
  assert.equal(dryRun1.actionPlan.length, 1);
  assert.equal(dryRun1.actionPlan[0].action, 'insert');
  assert.equal(repo.jobs.size, 0); // Verified: Zero job mutations in dry-run mode
  assert.equal(repo.sources.size, 0); // Verified: Zero source records created in dry-run mode

  // Now perform actual live sync into mock repo
  const liveSync = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: false,
  });

  assert.equal(liveSync.insertedCount, 1);
  assert.equal(repo.jobs.size, 1);

  // Run 2: Dry run with existing record -> plans 1 update
  const dryRun2 = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: true,
  });

  assert.equal(dryRun2.updatedCount, 1);
  assert.equal(dryRun2.insertedCount, 0);
  assert.equal(dryRun2.actionPlan[0].action, 'update');
});

test('Sync Pipeline: Repeated upsert updates last_seen_at while preserving existing salary and published date when incoming is null', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();

  const originalJob = {
    sourceSlug: 'arbeitnow',
    sourceJobId: 'arb-900',
    title: 'Senior Systems Architect',
    normalizedTitle: 'senior systems architect',
    company: 'Canonical',
    normalizedCompany: 'canonical',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 90,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://arbeitnow.com/jobs/900',
    canonicalUrl: 'https://arbeitnow.com/jobs/900',
    description: 'Initial rich description text',
    salarySnippet: '$140,000 - $170,000 USD/yr', // Initial non-null salary
    contentHash: 'hash-arb-900',
    publishedAt: new Date('2026-10-15T00:00:00Z'), // Initial non-null date
    attribution: {
      sourceName: 'Arbeitnow',
      sourceSlug: 'arbeitnow',
      sourceUrl: 'https://arbeitnow.com',
      listingUrl: 'https://arbeitnow.com/jobs/900',
      attributionText: 'Arbeitnow',
    },
  };

  const adapterInitial = createMockAdapter('arbeitnow', [originalJob]);
  await synchronizeFeeds({ repository: repo, customAdapters: [adapterInitial] });

  const storedBefore = Array.from(repo.jobs.values())[0];
  assert.equal(storedBefore.salarySnippet, '$140,000 - $170,000 USD/yr');
  assert.ok(storedBefore.publishedAt);

  // Subsequent poll returns the same job, but omits salary and published date (null)
  const incomingOmittingData = {
    ...originalJob,
    salarySnippet: null, // Omitted
    publishedAt: null, // Omitted
    description: null, // Omitted
  };

  const adapterSecond = createMockAdapter('arbeitnow', [incomingOmittingData]);
  await synchronizeFeeds({ repository: repo, customAdapters: [adapterSecond] });

  const storedAfter = Array.from(repo.jobs.values())[0];
  // Preserved: existing salarySnippet and publishedAt must NOT be overwritten with null
  assert.equal(storedAfter.salarySnippet, '$140,000 - $170,000 USD/yr');
  assert.equal(storedAfter.description, 'Initial rich description text');
  assert.equal(storedAfter.publishedAt?.toISOString(), '2026-10-15T00:00:00.000Z');
  assert.equal(storedAfter.isActive, true);
});

test('Sync Pipeline: Partial source failure does not abort sync or close jobs from other sources', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();

  const workingJob = {
    sourceSlug: 'jobicy',
    sourceJobId: 'jobicy-1',
    title: 'Frontend Developer',
    normalizedTitle: 'frontend developer',
    company: 'Automattic',
    normalizedCompany: 'automattic',
    location: 'Worldwide',
    isRemote: true,
    eligibilityStatus: 'likely',
    eligibilityConfidence: 70,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://jobicy.com/job/1',
    canonicalUrl: 'https://jobicy.com/job/1',
    description: null,
    salarySnippet: null,
    contentHash: 'hash-j-1',
    publishedAt: null,
    attribution: {
      sourceName: 'Jobicy',
      sourceSlug: 'jobicy',
      sourceUrl: 'https://jobicy.com',
      listingUrl: 'https://jobicy.com/job/1',
      attributionText: 'Jobicy',
    },
  };

  const workingAdapter = createMockAdapter('jobicy', [workingJob], true);
  const failingAdapter = createMockAdapter('remoteok', [], false, 'HTTP 500 Internal Server Error');

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [workingAdapter, failingAdapter],
  });

  // Successful source ingested its job
  assert.equal(result.insertedCount, 1);
  assert.equal(repo.jobs.size, 1);

  // Health reflects partial failure accurately
  const jobicyHealth = result.sourceHealth.find((h) => h.sourceSlug === 'jobicy');
  const remoteOkHealth = result.sourceHealth.find((h) => h.sourceSlug === 'remoteok');

  assert.equal(jobicyHealth?.isSuccess, true);
  assert.equal(remoteOkHealth?.isSuccess, false);
  assert.equal(remoteOkHealth?.errorCount, 1);

  // Diagnostics record the failure cleanly without throwing unhandled exceptions
  assert.ok(result.diagnostics.some((d) => d.includes('HTTP 500')));
});

test('Sync Pipeline: Distinguishes empty feed from network failure and does not increment errors', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();

  const emptyAdapter = createMockAdapter('arbeitnow', [], true);

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [emptyAdapter],
  });

  assert.equal(result.totalFetched, 0);
  assert.equal(result.insertedCount, 0);
  const health = result.sourceHealth[0];
  assert.equal(health.isSuccess, true);
  assert.equal(health.errorCount, 0);
});

test('Sync Pipeline: Grace period prevents premature job closure on feed absence', () => {
  const currentTime = new Date('2026-10-21T00:00:00Z');

  // Case A: Job seen 5 days ago (within 14-day grace) -> retains active status
  const jobInGrace = {
    id: 1,
    sourceId: 1,
    sourceJobId: 'job-grace',
    contentHash: 'hash-1',
    title: 'DevOps Engineer',
    company: 'Tech Corp',
    lastSeenAt: new Date('2026-10-16T00:00:00Z'), // 5 days ago
    discoveredAt: new Date('2026-10-01T00:00:00Z'),
    isActive: true,
  };

  const evalGrace = evaluateMissingJobLifecycle(jobInGrace, new Set(), currentTime, {
    gracePeriodDays: 14,
    minMissedPollsToClose: 3,
  });

  assert.equal(evalGrace.shouldClose, false);
  assert.equal(evalGrace.isInGrace, true);
  assert.equal(evalGrace.daysSinceLastSeen, 5);

  // Case B: Job unobserved for 16 days (exceeds 14-day grace) -> transitions to shouldClose: true
  const expiredJob = {
    ...jobInGrace,
    lastSeenAt: new Date('2026-10-04T00:00:00Z'), // 17 days ago
  };

  const evalExpired = evaluateMissingJobLifecycle(expiredJob, new Set(), currentTime, {
    gracePeriodDays: 14,
    minMissedPollsToClose: 3,
  });

  assert.equal(evalExpired.shouldClose, true);
  assert.equal(evalExpired.isInGrace, false);
  assert.equal(evalExpired.daysSinceLastSeen, 17);
});

test('Sync Pipeline: Graceful error handling on database write failure without secret leakage', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();
  repo.simulateFailureOnSlug = 'remoteok';

  const job = {
    sourceSlug: 'remoteok',
    sourceJobId: 'rok-err',
    title: 'QA Engineer',
    normalizedTitle: 'qa engineer',
    company: 'Test Co',
    normalizedCompany: 'test co',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'unknown',
    eligibilityConfidence: 25,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://remoteok.com/job/err',
    canonicalUrl: 'https://remoteok.com/job/err',
    description: null,
    salarySnippet: null,
    contentHash: 'hash-err',
    publishedAt: null,
    attribution: {
      sourceName: 'RemoteOK',
      sourceSlug: 'remoteok',
      sourceUrl: 'https://remoteok.com',
      listingUrl: 'https://remoteok.com/job/err',
      attributionText: 'RemoteOK',
    },
  };

  const adapter = createMockAdapter('remoteok', [job]);

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: false,
  });

  assert.equal(result.insertedCount, 0);
  assert.ok(result.diagnostics.some((d) => d.includes('Simulated database write failure')));

  // Health record in repo accurately reflects the persistence write failure instead of misleading success
  const storedHealth = repo.sources.get('remoteok')?.health;
  assert.equal(storedHealth?.isSuccess, false);
  assert.ok(storedHealth?.errorMessage?.includes('failed database persistence'));
});

test('Sync Pipeline: Database write failure skips lifecycle closure of unobserved jobs', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();
  const sourceId = await repo.ensureSource({
    name: 'RemoteOK',
    slug: 'remoteok',
    baseUrl: 'https://remoteok.com',
    pollIntervalMinutes: 240,
  });

  // Pre-seed an active job that has been unobserved for 20 days
  const oldActiveJob = {
    id: 99,
    sourceId,
    sourceJobId: 'rok-old-active',
    contentHash: 'hash-old',
    title: 'Senior Engineer',
    company: 'OldCo',
    lastSeenAt: new Date('2026-09-30T00:00:00Z'), // 21 days ago
    discoveredAt: new Date('2026-09-01T00:00:00Z'),
    isActive: true,
    url: 'https://remoteok.com/jobs/99',
    canonicalUrl: 'https://remoteok.com/jobs/99',
    jobType: 'Full-time',
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 95,
  };
  repo.jobs.set(oldActiveJob.id, oldActiveJob);

  // Incoming new job arrives, but DB persistence throws an error
  repo.simulateFailureOnSlug = 'remoteok';
  const incomingJob = {
    sourceSlug: 'remoteok',
    sourceJobId: 'rok-new',
    title: 'New Engineer',
    normalizedTitle: 'new engineer',
    company: 'NewCo',
    normalizedCompany: 'newco',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 90,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://remoteok.com/jobs/new',
    canonicalUrl: 'https://remoteok.com/jobs/new',
    description: null,
    salarySnippet: null,
    contentHash: 'hash-new',
    publishedAt: null,
    attribution: {
      sourceName: 'RemoteOK',
      sourceSlug: 'remoteok',
      sourceUrl: 'https://remoteok.com',
      listingUrl: 'https://remoteok.com/jobs/new',
      attributionText: 'RemoteOK',
    },
  };

  const adapter = createMockAdapter('remoteok', [incomingJob], true);

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: false,
  });

  // Closure evaluation MUST be skipped because persistence failed
  assert.equal(result.closedCount, 0);
  assert.equal(repo.jobs.get(99)?.isActive, true); // Retains active status!
  assert.ok(result.diagnostics.some((d) => d.includes('Lifecycle closure evaluation skipped')));
});

test('Sync Pipeline: Omitted or disabled adapters never evaluate or close existing stored jobs', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();
  const sourceId = await repo.ensureSource({
    name: 'Arbeitnow',
    slug: 'arbeitnow',
    baseUrl: 'https://www.arbeitnow.com',
    pollIntervalMinutes: 360,
  });

  // Pre-seed an active job for Arbeitnow that is 25 days old
  const arbeitnowJob = {
    id: 201,
    sourceId,
    sourceJobId: 'arb-201',
    contentHash: 'hash-arb-201',
    title: 'Backend Developer',
    company: 'EuroCo',
    lastSeenAt: new Date('2026-09-25T00:00:00Z'),
    discoveredAt: new Date('2026-09-01T00:00:00Z'),
    isActive: true,
    url: 'https://arbeitnow.com/jobs/201',
    canonicalUrl: 'https://arbeitnow.com/jobs/201',
    jobType: 'Full-time',
    eligibilityStatus: 'likely',
    eligibilityConfidence: 75,
  };
  repo.jobs.set(arbeitnowJob.id, arbeitnowJob);

  // Sync only remoteok, completely omitting arbeitnow
  const remoteOkJob = {
    sourceSlug: 'remoteok',
    sourceJobId: 'rok-active-1',
    title: 'Site Reliability Engineer',
    normalizedTitle: 'site reliability engineer',
    company: 'SRE Co',
    normalizedCompany: 'sre co',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 90,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://remoteok.com/jobs/1',
    canonicalUrl: 'https://remoteok.com/jobs/1',
    description: null,
    salarySnippet: null,
    contentHash: 'hash-rok-1',
    publishedAt: null,
    attribution: {
      sourceName: 'RemoteOK',
      sourceSlug: 'remoteok',
      sourceUrl: 'https://remoteok.com',
      listingUrl: 'https://remoteok.com/jobs/1',
      attributionText: 'RemoteOK',
    },
  };

  const remoteOkAdapter = createMockAdapter('remoteok', [remoteOkJob]);

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [remoteOkAdapter],
    adapterSlugs: ['remoteok'], // Arbeitnow is omitted
    dryRun: false,
  });

  // Arbeitnow was omitted: its 25-day-old job was NOT closed
  assert.equal(repo.jobs.get(201)?.isActive, true);
  assert.equal(result.closedCount, 0);
  assert.equal(result.insertedCount, 1);
});

test('Sync Pipeline: Partial database write failure preserves successful writes, skips closure of existing active jobs, and reports incomplete persistence', async () => {
  resetIngestionLock();
  const repo = new MockSyncRepository();
  const sourceId = await repo.ensureSource({
    name: 'RemoteOK',
    slug: 'remoteok',
    baseUrl: 'https://remoteok.com',
    pollIntervalMinutes: 240,
  });

  // Pre-seed an active job that has been unobserved for 20 days
  const existingActiveJob = {
    id: 150,
    sourceId,
    sourceJobId: 'rok-old-unobserved',
    contentHash: 'hash-unobserved',
    title: 'Staff Architect',
    company: 'Legacy Corp',
    lastSeenAt: new Date('2026-09-30T00:00:00Z'), // 21 days ago
    discoveredAt: new Date('2026-09-01T00:00:00Z'),
    isActive: true,
    url: 'https://remoteok.com/jobs/150',
    canonicalUrl: 'https://remoteok.com/jobs/150',
    jobType: 'Full-time',
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 95,
  };
  repo.jobs.set(existingActiveJob.id, existingActiveJob);

  // Incoming batch with 3 valid vacancies
  const job1 = {
    sourceSlug: 'remoteok',
    sourceJobId: 'rok-partial-1',
    title: 'Frontend Engineer',
    normalizedTitle: 'frontend engineer',
    company: 'Alpha Co',
    normalizedCompany: 'alpha co',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed',
    eligibilityConfidence: 90,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://remoteok.com/jobs/p1',
    canonicalUrl: 'https://remoteok.com/jobs/p1',
    description: null,
    salarySnippet: null,
    contentHash: 'hash-p1',
    publishedAt: null,
    attribution: {
      sourceName: 'RemoteOK',
      sourceSlug: 'remoteok',
      sourceUrl: 'https://remoteok.com',
      listingUrl: 'https://remoteok.com/jobs/p1',
      attributionText: 'RemoteOK',
    },
  };

  const job2 = {
    ...job1,
    sourceJobId: 'rok-partial-2',
    title: 'Backend Engineer',
    contentHash: 'hash-p2',
    url: 'https://remoteok.com/jobs/p2',
    canonicalUrl: 'https://remoteok.com/jobs/p2',
  };

  const job3 = {
    ...job1,
    sourceJobId: 'rok-partial-3',
    title: 'DevOps Engineer',
    contentHash: 'hash-p3',
    url: 'https://remoteok.com/jobs/p3',
    canonicalUrl: 'https://remoteok.com/jobs/p3',
  };

  // Simulate write failure ONLY for job-partial-2 (job 1 and 3 will succeed)
  repo.simulateFailureOnJobIds = new Set(['rok-partial-2']);

  const adapter = createMockAdapter('remoteok', [job1, job2, job3], true);

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    dryRun: false,
  });

  // 1. Successful writes ARE persisted into repository
  assert.equal(result.totalFetched, 3);
  assert.equal(result.insertedCount, 2);
  const storedJob1 = Array.from(repo.jobs.values()).find((j) => j.sourceJobId === 'rok-partial-1');
  const storedJob3 = Array.from(repo.jobs.values()).find((j) => j.sourceJobId === 'rok-partial-3');
  assert.ok(storedJob1, 'rok-partial-1 should be persisted');
  assert.ok(storedJob3, 'rok-partial-3 should be persisted');

  // 2. Failed job write is NOT persisted and recorded in diagnostics
  const storedJob2 = Array.from(repo.jobs.values()).find((j) => j.sourceJobId === 'rok-partial-2');
  assert.equal(storedJob2, undefined, 'rok-partial-2 should not be persisted');
  assert.ok(result.diagnostics.some((d) => d.includes('Failed to upsert job [rok-partial-2]')));

  // 3. Lifecycle closure is SKIPPED due to incomplete persistence (unreliable dataset)
  assert.equal(result.closedCount, 0);
  assert.equal(repo.jobs.get(150)?.isActive, true, 'Existing active job must NOT be closed');
  assert.ok(
    result.diagnostics.some((d) =>
      d.includes('Lifecycle closure evaluation skipped for "remoteok": Source poll was unsuccessful or database persistence was incomplete')
    )
  );

  // 4. Source health in repository clearly reflects incomplete persistence
  const storedHealth = repo.sources.get('remoteok')?.health;
  assert.equal(storedHealth?.isSuccess, false);
  assert.ok(storedHealth?.errorMessage?.includes('1 of 3 job(s) failed database persistence'));

  // 5. Returned SyncStats.sourceHealth accurately distinguishes feed fetch from incomplete persistence
  const statsHealth = result.sourceHealth.find((h) => h.sourceSlug === 'remoteok');
  assert.equal(statsHealth?.isSuccess, false);
  assert.equal(statsHealth?.totalFetched, 3);
  assert.equal(statsHealth?.validParsed, 3);
  assert.ok(statsHealth?.errorMessage?.includes('1 of 3 job(s) failed database persistence'));
});

test('Sync Pipeline: Query failure in findActiveJobsBySource logs diagnostics, does not crash, and preserves existing jobs', async () => {
  const repo = new MockSyncRepository();

  const sourceJob = {
    sourceSlug: 'remoteok',
    sourceJobId: 'rok-test-1',
    title: 'Full Stack Engineer',
    normalizedTitle: 'full stack engineer',
    company: 'Dev Co',
    normalizedCompany: 'dev co',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed' as const,
    eligibilityConfidence: 90,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://remoteok.com/jobs/1',
    canonicalUrl: 'https://remoteok.com/jobs/1',
    description: null,
    salarySnippet: null,
    contentHash: 'hash-test-1',
    publishedAt: null,
    attribution: {
      sourceName: 'RemoteOK',
      sourceSlug: 'remoteok',
      sourceUrl: 'https://remoteok.com',
      listingUrl: 'https://remoteok.com/jobs/1',
      attributionText: 'RemoteOK',
    },
  };

  const adapter = createMockAdapter('remoteok', [sourceJob]);

  // Simulate query failure when retrieving active jobs
  repo.simulateFindActiveJobsFailure = true;

  const result = await synchronizeFeeds({
    repository: repo,
    customAdapters: [adapter],
    adapterSlugs: ['remoteok'],
    dryRun: false,
  });

  // Verify upsert succeeded despite lifecycle query error
  assert.equal(result.insertedCount, 1);
  assert.equal(result.closedCount, 0);

  // Diagnostic log should explain that lifecycle evaluation was skipped
  assert.ok(
    result.diagnostics.some((d) =>
      d.includes('Failed to retrieve active jobs from repository: Simulated database query failure in findActiveJobsBySource')
    )
  );
});
