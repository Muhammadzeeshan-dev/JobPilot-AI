import test from 'node:test';
import assert from 'node:assert/strict';
import {
  runIngestionBatch,
  resetIngestionLock,
  isIngestionLocked,
} from '../src/lib/ingestion/runner.ts';
import type { JobFeedAdapter, AdapterFetchResult } from '../src/lib/ingestion/types.ts';

function createMockAdapter(slug: string, name: string, jobs: any[]): JobFeedAdapter {
  return {
    slug,
    name,
    baseUrl: `https://${slug}.com`,
    endpoint: `https://${slug}.com/api`,
    async fetchJobs(): Promise<AdapterFetchResult> {
      return {
        jobs,
        health: {
          sourceSlug: slug,
          isSuccess: true,
          errorCount: 0,
          durationMs: 15,
          totalFetched: jobs.length,
          validParsed: jobs.length,
          skippedMalformed: 0,
          timestamp: new Date(),
        },
        diagnostics: [],
      };
    },
  };
}

test('Runner: Aggregates jobs across multiple adapters and records health outcomes', async () => {
  resetIngestionLock();

  const mockJobA = {
    sourceSlug: 'source-a',
    sourceJobId: 'job-1',
    title: 'Senior Engineer',
    normalizedTitle: 'senior engineer',
    company: 'Acme Corp',
    normalizedCompany: 'acme',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'unknown',
    eligibilityConfidence: 25,
    eligibilityReasons: ['Generic remote'],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://acme.com/job-1',
    canonicalUrl: 'https://acme.com/job-1',
    description: 'Work with us',
    salarySnippet: null,
    contentHash: 'hash-aaa',
    publishedAt: null,
    attribution: {
      sourceName: 'Source A',
      sourceSlug: 'source-a',
      sourceUrl: 'https://source-a.com',
      listingUrl: 'https://acme.com/job-1',
      attributionText: 'Discovered via Source A',
    },
  };

  const mockJobB = {
    sourceSlug: 'source-b',
    sourceJobId: 'job-2',
    title: 'Lead Designer',
    normalizedTitle: 'lead designer',
    company: 'Design Studio',
    normalizedCompany: 'design studio',
    location: 'Worldwide',
    isRemote: true,
    eligibilityStatus: 'likely',
    eligibilityConfidence: 70,
    eligibilityReasons: ['Worldwide remote'],
    eligibilityEvidence: {},
    jobType: 'Full-time',
    url: 'https://design.com/job-2',
    canonicalUrl: 'https://design.com/job-2',
    description: 'Work globally',
    salarySnippet: null,
    contentHash: 'hash-bbb',
    publishedAt: null,
    attribution: {
      sourceName: 'Source B',
      sourceSlug: 'source-b',
      sourceUrl: 'https://source-b.com',
      listingUrl: 'https://design.com/job-2',
      attributionText: 'Discovered via Source B',
    },
  };

  const adapterA = createMockAdapter('source-a', 'Source A', [mockJobA]);
  const adapterB = createMockAdapter('source-b', 'Source B', [mockJobB]);

  const batchResult = await runIngestionBatch({
    customAdapters: [adapterA, adapterB],
    interAdapterDelayMs: 0,
  });

  assert.equal(batchResult.isSuccess, true);
  assert.equal(batchResult.totalIngested, 2);
  assert.equal(batchResult.jobs.length, 2);
  assert.equal(batchResult.health.length, 2);
  assert.equal(batchResult.duplicateWithinSourceCount, 0);
  assert.equal(isIngestionLocked(), false); // Lock cleanly released
});

test('Runner: Drops duplicate jobs within the same source', async () => {
  resetIngestionLock();

  const duplicateJob1 = {
    sourceSlug: 'source-c',
    sourceJobId: 'dup-101',
    title: 'Staff Architect',
    normalizedTitle: 'staff architect',
    company: 'Big Corp',
    normalizedCompany: 'big corp',
    url: 'https://bigcorp.com/job/101',
    canonicalUrl: 'https://bigcorp.com/job/101',
    contentHash: 'hash-dup-1',
    eligibilityStatus: 'unknown',
    eligibilityConfidence: 25,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    attribution: {
      sourceName: 'Source C',
      sourceSlug: 'source-c',
      sourceUrl: 'https://source-c.com',
      listingUrl: 'https://bigcorp.com/job/101',
      attributionText: 'Source C',
    },
  };

  const duplicateJob2 = { ...duplicateJob1 }; // Exact duplicate sourceJobId

  const adapterC = createMockAdapter('source-c', 'Source C', [duplicateJob1, duplicateJob2]);

  const batchResult = await runIngestionBatch({
    customAdapters: [adapterC],
    interAdapterDelayMs: 0,
  });

  assert.equal(batchResult.totalIngested, 1);
  assert.equal(batchResult.duplicateWithinSourceCount, 1);
  assert.ok(
    batchResult.diagnostics.some((d) => d.includes('Duplicate source-level vacancy dropped'))
  );
});

test('Runner: Detects cross-source similarity clusters without merging rows', async () => {
  resetIngestionLock();

  // Same vacancy cross-posted to Source X and Source Y (identical contentHash)
  const jobOnSourceX = {
    sourceSlug: 'source-x',
    sourceJobId: 'x-500',
    title: 'DevOps Engineer',
    normalizedTitle: 'devops engineer',
    company: 'CloudFlow',
    normalizedCompany: 'cloudflow',
    url: 'https://cloudflow.io/careers/500?utm_source=x',
    canonicalUrl: 'https://cloudflow.io/careers/500',
    contentHash: 'shared-content-hash-777',
    eligibilityStatus: 'likely',
    eligibilityConfidence: 70,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    attribution: {
      sourceName: 'Source X',
      sourceSlug: 'source-x',
      sourceUrl: 'https://source-x.com',
      listingUrl: 'https://cloudflow.io/careers/500?utm_source=x',
      attributionText: 'Source X',
    },
  };

  const jobOnSourceY = {
    sourceSlug: 'source-y',
    sourceJobId: 'y-800',
    title: 'DevOps Engineer',
    normalizedTitle: 'devops engineer',
    company: 'CloudFlow',
    normalizedCompany: 'cloudflow',
    url: 'https://cloudflow.io/careers/500?utm_source=y',
    canonicalUrl: 'https://cloudflow.io/careers/500',
    contentHash: 'shared-content-hash-777', // Identical hash
    eligibilityStatus: 'likely',
    eligibilityConfidence: 70,
    eligibilityReasons: [],
    eligibilityEvidence: {},
    attribution: {
      sourceName: 'Source Y',
      sourceSlug: 'source-y',
      sourceUrl: 'https://source-y.com',
      listingUrl: 'https://cloudflow.io/careers/500?utm_source=y',
      attributionText: 'Source Y',
    },
  };

  const adapterX = createMockAdapter('source-x', 'Source X', [jobOnSourceX]);
  const adapterY = createMockAdapter('source-y', 'Source Y', [jobOnSourceY]);

  const batchResult = await runIngestionBatch({
    customAdapters: [adapterX, adapterY],
    interAdapterDelayMs: 0,
  });

  // Both jobs are preserved (not collapsed)
  assert.equal(batchResult.totalIngested, 2);
  // Cross-source cluster is recorded
  assert.ok(batchResult.crossSourceClusters['shared-content-hash-777']);
  assert.equal(batchResult.crossSourceClusters['shared-content-hash-777'].count, 2);
  assert.deepEqual(
    batchResult.crossSourceClusters['shared-content-hash-777'].sources.sort(),
    ['source-x', 'source-y'].sort()
  );

  // Single source with distinct vacancies sharing a hash should not form a cross-source cluster
  const jobSingle1 = { ...jobOnSourceX, sourceJobId: 'single-1', contentHash: 'single-source-hash' };
  const jobSingle2 = { ...jobOnSourceX, sourceJobId: 'single-2', contentHash: 'single-source-hash' };
  const adapterSingle = createMockAdapter('source-x', 'Source X', [jobSingle1, jobSingle2]);
  const singleResult = await runIngestionBatch({
    customAdapters: [adapterSingle],
    interAdapterDelayMs: 0,
  });
  assert.equal(singleResult.crossSourceClusters['single-source-hash'], undefined);
});

test('Runner: Enforces in-process concurrency lock to prevent overlapping runs', async () => {
  resetIngestionLock();

  const slowAdapter: JobFeedAdapter = {
    slug: 'slow',
    name: 'Slow Adapter',
    baseUrl: 'https://slow.com',
    endpoint: 'https://slow.com/api',
    async fetchJobs() {
      await new Promise((r) => setTimeout(r, 80));
      return {
        jobs: [],
        health: {
          sourceSlug: 'slow',
          isSuccess: true,
          errorCount: 0,
          durationMs: 80,
          totalFetched: 0,
          validParsed: 0,
          skippedMalformed: 0,
          timestamp: new Date(),
        },
        diagnostics: [],
      };
    },
  };

  // Launch run 1
  const run1Promise = runIngestionBatch({ customAdapters: [slowAdapter] });

  // Attempt run 2 immediately while run 1 holds the lock
  const run2Result = await runIngestionBatch({ customAdapters: [slowAdapter] });

  assert.equal(run2Result.lockedError, true);
  assert.equal(run2Result.isSuccess, false);
  assert.ok(run2Result.diagnostics[0].includes('concurrency lock held'));

  // Wait for run 1 to complete and verify lock is released
  const run1Result = await run1Promise;
  assert.equal(run1Result.isSuccess, true);
  assert.equal(isIngestionLocked(), false);
});
