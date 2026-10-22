import type {
  SyncConfig,
  SyncStats,
  SyncRepository,
  JobSyncActionPlan,
  ExistingJobSummary,
} from './types.ts';
import { APPROVED_SOURCE_SEEDS } from './seeds.ts';
import { evaluateMissingJobLifecycle } from './lifecycle.ts';
import {
  runIngestionBatch,
  isIngestionLocked,
} from '../ingestion/runner.ts';
import type { JobFeedAdapter, SourceHealthOutcome } from '../ingestion/types.ts';

export interface SynchronizeFeedsOptions extends SyncConfig {
  repository: SyncRepository;
  customAdapters?: JobFeedAdapter[];
  customFetch?: typeof fetch;
}

/**
 * Orchestrates end-to-end feed synchronization with full lifecycle grace period management,
 * idempotent upserts, and comprehensive dry-run support.
 *
 * Safety guarantees:
 * 1. Checks in-process lock to prevent overlapping synchronization runs.
 * 2. Seeds approved source records idempotently.
 * 3. Never overwrites existing useful fields (salary, published dates) with nulls.
 * 4. Never closes jobs if the source poll was unsuccessful.
 * 5. Applies configurable grace periods before transitioning unobserved jobs to closed.
 * 6. Dry-run mode calculates exact planned actions without database modifications.
 */
export async function synchronizeFeeds(
  options: SynchronizeFeedsOptions
): Promise<SyncStats> {
  const startTime = Date.now();
  const dryRun = options.dryRun ?? false;
  const repo = options.repository;

  const diagnostics: string[] = [];
  const actionPlan: JobSyncActionPlan[] = [];

  let insertedCount = 0;
  let updatedCount = 0;
  let unchangedCount = 0;
  let closedCount = 0;
  let inGraceCount = 0;

  // 1. Check concurrency lock
  if (isIngestionLocked()) {
    return {
      dryRun,
      totalFetched: 0,
      insertedCount: 0,
      updatedCount: 0,
      unchangedCount: 0,
      closedCount: 0,
      inGraceCount: 0,
      duplicateDroppedCount: 0,
      sourceHealth: [],
      crossSourceClusters: {},
      actionPlan: [],
      diagnostics: ['Synchronization aborted: Ingestion run is currently locked by an active process.'],
      durationMs: Date.now() - startTime,
    };
  }

  // 2. Fetch & normalize batch via ingestion runner
  const batch = await runIngestionBatch({
    adapterSlugs: options.adapterSlugs,
    customAdapters: options.customAdapters,
    customFetch: options.customFetch,
    interAdapterDelayMs: options.interAdapterDelayMs ?? 100,
  });

  diagnostics.push(...batch.diagnostics);

  // Group fetched jobs by source slug
  const jobsBySource = new Map<string, typeof batch.jobs>();
  for (const job of batch.jobs) {
    if (!jobsBySource.has(job.sourceSlug)) {
      jobsBySource.set(job.sourceSlug, []);
    }
    jobsBySource.get(job.sourceSlug)!.push(job);
  }

  // Group health outcomes by slug to track effective status post-persistence
  const healthBySlug = new Map<string, SourceHealthOutcome>();
  for (const h of batch.health) {
    healthBySlug.set(h.sourceSlug, { ...h });
  }

  // 3. Process each approved source
  for (const seed of APPROVED_SOURCE_SEEDS) {
    if (options.adapterSlugs && !options.adapterSlugs.includes(seed.slug)) {
      continue;
    }

    const health = healthBySlug.get(seed.slug);
    const sourceJobs = jobsBySource.get(seed.slug) ?? [];

    let sourceId = 0;
    if (dryRun) {
      if (repo.findSourceBySlug) {
        const existingId = await repo.findSourceBySlug(seed.slug);
        sourceId = existingId ?? 0;
      }
    } else {
      try {
        sourceId = await repo.ensureSource(seed);
      } catch (seedErr) {
        diagnostics.push(
          `Failed to seed/verify source registry for "${seed.slug}": ${
            seedErr instanceof Error ? seedErr.message : String(seedErr)
          }`
        );
        continue;
      }
    }

    // Set of observed job IDs from this source in the current poll
    const observedJobIds = new Set<string>();
    let upsertFailures = 0;

    // In dry-run, batch-lookup existing IDs if supported by repository to eliminate N+1 query latency
    let existingIdSet: Set<string> | null = null;
    if (dryRun && sourceId !== 0 && repo.findExistingSourceJobIds) {
      try {
        existingIdSet = await repo.findExistingSourceJobIds(
          sourceId,
          sourceJobs.map((j) => j.sourceJobId)
        );
      } catch (batchErr) {
        diagnostics.push(
          `Batch key lookup failed for ${seed.slug}, falling back to key-by-key check: ${String(batchErr)}`
        );
      }
    }

    // 4. Upsert/Plan observed jobs
    for (const job of sourceJobs) {
      observedJobIds.add(job.sourceJobId);

      if (dryRun) {
        const isExisting =
          sourceId === 0
            ? false
            : existingIdSet !== null
              ? existingIdSet.has(job.sourceJobId)
              : Boolean(await repo.findJobBySourceKey(sourceId, job.sourceJobId));

        if (!isExisting) {
          insertedCount++;
          actionPlan.push({
            action: 'insert',
            sourceSlug: seed.slug,
            sourceJobId: job.sourceJobId,
            title: job.title,
            company: job.company,
            reason: 'New vacancy not previously seen in repository.',
          });
        } else {
          updatedCount++;
          actionPlan.push({
            action: 'update',
            sourceSlug: seed.slug,
            sourceJobId: job.sourceJobId,
            title: job.title,
            company: job.company,
            reason: 'Existing vacancy rediscovered; refreshing lastSeenAt and preserving existing data.',
          });
        }
      } else {
        try {
          const outcome = await repo.upsertJob(job, sourceId);
          if (outcome.action === 'inserted') insertedCount++;
          else if (outcome.action === 'updated') updatedCount++;
          else unchangedCount++;
        } catch (upsertErr) {
          upsertFailures++;
          diagnostics.push(
            `Failed to upsert job [${job.sourceJobId}] from ${seed.slug}: ${
              upsertErr instanceof Error ? upsertErr.message : String(upsertErr)
            }`
          );
        }
      }
    }

    // Determine effective source health accounting for persistence outcome
    let effectiveHealth = health ? { ...health } : undefined;
    if (effectiveHealth) {
      if (upsertFailures > 0) {
        effectiveHealth.errorCount += upsertFailures;
        const writeMsg = `${upsertFailures} of ${sourceJobs.length} job(s) failed database persistence`;
        effectiveHealth.errorMessage = effectiveHealth.errorMessage
          ? `${effectiveHealth.errorMessage}; ${writeMsg}`
          : writeMsg;

        // If any write failures occurred, persistence was incomplete and cannot be considered successful
        effectiveHealth.isSuccess = false;
      }
      healthBySlug.set(seed.slug, effectiveHealth);

      if (!dryRun) {
        try {
          await repo.updateSourceHealth(effectiveHealth);
        } catch (healthErr) {
          diagnostics.push(`Failed to update health telemetry for "${seed.slug}": ${String(healthErr)}`);
        }
      }
    }

    // 5. Lifecycle Grace Evaluation for unobserved jobs
    // Safety check: NEVER evaluate closure if source poll or database persistence was incomplete/unsuccessful!
    if (!effectiveHealth || !effectiveHealth.isSuccess || upsertFailures > 0) {
      diagnostics.push(
        `Lifecycle closure evaluation skipped for "${seed.slug}": Source poll was unsuccessful or database persistence was incomplete (${upsertFailures} write failure(s)); observed dataset is unreliable.`
      );
      continue;
    }

    let activeStoredJobs: ExistingJobSummary[] = [];
    try {
      activeStoredJobs = await repo.findActiveJobsBySource(sourceId);
    } catch (activeJobsErr) {
      diagnostics.push(
        `Lifecycle closure evaluation skipped for "${seed.slug}": Failed to retrieve active jobs from repository: ${
          activeJobsErr instanceof Error ? activeJobsErr.message : String(activeJobsErr)
        }`
      );
      continue;
    }
    const jobsToClose: number[] = [];

    for (const storedJob of activeStoredJobs) {
      // Only inspect jobs not present in the current successful poll
      if (observedJobIds.has(storedJob.sourceJobId)) {
        continue;
      }

      const lifecycle = evaluateMissingJobLifecycle(
        storedJob,
        observedJobIds,
        new Date(),
        {
          gracePeriodDays: options.gracePeriodDays ?? 14,
          minMissedPollsToClose: options.minMissedPollsToClose ?? 3,
        }
      );

      if (lifecycle.shouldClose) {
        closedCount++;
        actionPlan.push({
          action: 'close',
          sourceSlug: seed.slug,
          sourceJobId: storedJob.sourceJobId,
          title: storedJob.title,
          company: storedJob.company,
          reason: lifecycle.reason,
        });
        jobsToClose.push(storedJob.id);
      } else if (lifecycle.isInGrace) {
        inGraceCount++;
        actionPlan.push({
          action: 'in_grace',
          sourceSlug: seed.slug,
          sourceJobId: storedJob.sourceJobId,
          title: storedJob.title,
          company: storedJob.company,
          reason: lifecycle.reason,
        });
      }
    }

    // Close expired jobs if not dry-run
    if (!dryRun && jobsToClose.length > 0) {
      try {
        await repo.closeJobs(jobsToClose, 'Exceeded grace period across successful polling cycles.');
      } catch (closeErr) {
        diagnostics.push(`Failed to close expired jobs for ${seed.slug}: ${String(closeErr)}`);
      }
    }
  }

  return {
    dryRun,
    totalFetched: batch.totalIngested,
    insertedCount,
    updatedCount,
    unchangedCount,
    closedCount,
    inGraceCount,
    duplicateDroppedCount: batch.duplicateWithinSourceCount,
    sourceHealth: Array.from(healthBySlug.values()),
    crossSourceClusters: batch.crossSourceClusters,
    actionPlan,
    diagnostics,
    durationMs: Date.now() - startTime,
  };
}
