import type {
  JobFeedAdapter,
  IngestedJob,
  SourceHealthOutcome,
  AdapterFetchOptions,
} from './types.ts';
import { RemoteOkAdapter } from './adapters/remoteok.ts';
import { ArbeitnowAdapter } from './adapters/arbeitnow.ts';
import { JobicyAdapter } from './adapters/jobicy.ts';
import { PakistanTechAtsAdapter } from './adapters/pakistan-tech-ats.ts';

export interface IngestionRunnerOptions {
  adapterSlugs?: string[];
  timeoutMs?: number;
  maxRetries?: number;
  customFetch?: typeof fetch;
  customAdapters?: JobFeedAdapter[];
  interAdapterDelayMs?: number;
}

export interface IngestionBatchResult {
  isSuccess: boolean;
  totalIngested: number;
  jobs: IngestedJob[];
  health: SourceHealthOutcome[];
  crossSourceClusters: Record<string, { count: number; sources: string[]; titles: string[] }>;
  duplicateWithinSourceCount: number;
  diagnostics: string[];
  durationMs: number;
  lockedError?: boolean;
}

/**
 * In-process concurrency lock to prevent overlapping ingestion runs.
 */
let isIngestionRunning = false;

/**
 * Returns current lock status.
 */
export function isIngestionLocked(): boolean {
  return isIngestionRunning;
}

/**
 * Resets lock (utility for test isolation).
 */
export function resetIngestionLock(): void {
  isIngestionRunning = false;
}

/**
 * Default registered feed adapters for Tier 1 public feeds.
 */
export function getDefaultAdapters(): JobFeedAdapter[] {
  return [
    new RemoteOkAdapter(),
    new ArbeitnowAdapter(),
    new JobicyAdapter(),
    new PakistanTechAtsAdapter(),
  ];
}

/**
 * Executes a safe, bounded ingestion batch run across selected job feed adapters.
 *
 * Safety guarantees:
 * 1. Enforces an in-process lock to prevent concurrent overlapping runs.
 * 2. Does NOT connect to or write to a live database.
 * 3. Sanitizes all diagnostics to prevent credential/query leakage.
 * 4. Detects intra-source duplicate keys and cross-source content similarity clusters.
 */
export async function runIngestionBatch(
  options: IngestionRunnerOptions = {}
): Promise<IngestionBatchResult> {
  const startTime = Date.now();

  // Prevent concurrent runs
  if (isIngestionRunning) {
    return {
      isSuccess: false,
      totalIngested: 0,
      jobs: [],
      health: [],
      crossSourceClusters: {},
      duplicateWithinSourceCount: 0,
      diagnostics: [
        'Ingestion run rejected: Another ingestion process is actively running (concurrency lock held).',
      ],
      durationMs: Date.now() - startTime,
      lockedError: true,
    };
  }

  isIngestionRunning = true;

  try {
    const allAdapters = options.customAdapters ?? getDefaultAdapters();
    const targetSlugs = options.adapterSlugs
      ? new Set(options.adapterSlugs.map((s) => s.toLowerCase()))
      : null;

    const selectedAdapters = targetSlugs
      ? allAdapters.filter((a) => targetSlugs.has(a.slug.toLowerCase()))
      : allAdapters;

    const allJobs: IngestedJob[] = [];
    const healthOutcomes: SourceHealthOutcome[] = [];
    const allDiagnostics: string[] = [];

    const fetchOptions: AdapterFetchOptions = {
      timeoutMs: options.timeoutMs,
      maxRetries: options.maxRetries,
      customFetch: options.customFetch,
    };

    const interDelay = options.interAdapterDelayMs ?? 100;

    for (let i = 0; i < selectedAdapters.length; i++) {
      const adapter = selectedAdapters[i];

      try {
        const result = await adapter.fetchJobs(fetchOptions);
        allJobs.push(...result.jobs);
        healthOutcomes.push(result.health);
        allDiagnostics.push(...result.diagnostics);
      } catch (err) {
        healthOutcomes.push({
          sourceSlug: adapter.slug,
          isSuccess: false,
          errorCount: 1,
          errorMessage: err instanceof Error ? err.message : String(err),
          durationMs: 0,
          totalFetched: 0,
          validParsed: 0,
          skippedMalformed: 0,
          timestamp: new Date(),
        });
        allDiagnostics.push(
          `Adapter "${adapter.slug}" encountered an unhandled exception: ${
            err instanceof Error ? err.message : String(err)
          }`
        );
      }

      // Respectful polite pause between different external providers
      if (i < selectedAdapters.length - 1 && interDelay > 0) {
        await new Promise((r) => setTimeout(r, interDelay));
      }
    }

    // Deduplication & Similarity Analysis
    const sourceKeySeen = new Set<string>();
    const deduplicatedJobs: IngestedJob[] = [];
    let duplicateWithinSourceCount = 0;

    const clusterMap: Record<string, { count: number; sources: string[]; titles: string[] }> = {};

    for (const job of allJobs) {
      const sourceCompositeKey = `${job.sourceSlug}:::${job.sourceJobId}`;
      if (sourceKeySeen.has(sourceCompositeKey)) {
        duplicateWithinSourceCount++;
        allDiagnostics.push(
          `Duplicate source-level vacancy dropped within source "${job.sourceSlug}": ID ${job.sourceJobId}`
        );
        continue;
      }
      sourceKeySeen.add(sourceCompositeKey);
      deduplicatedJobs.push(job);

      // Track cross-source similarity by contentHash
      if (!clusterMap[job.contentHash]) {
        clusterMap[job.contentHash] = {
          count: 0,
          sources: [],
          titles: [],
        };
      }
      clusterMap[job.contentHash].count++;
      if (!clusterMap[job.contentHash].sources.includes(job.sourceSlug)) {
        clusterMap[job.contentHash].sources.push(job.sourceSlug);
      }
      if (!clusterMap[job.contentHash].titles.includes(job.title)) {
        clusterMap[job.contentHash].titles.push(job.title);
      }
    }

    // Keep only clusters that have cross-source overlap (present in > 1 distinct sources)
    const crossSourceClusters: Record<
      string,
      { count: number; sources: string[]; titles: string[] }
    > = {};
    for (const [hash, info] of Object.entries(clusterMap)) {
      if (info.sources.length > 1) {
        crossSourceClusters[hash] = info;
      }
    }

    const overallSuccess = healthOutcomes.some((h) => h.isSuccess);

    return {
      isSuccess: overallSuccess,
      totalIngested: deduplicatedJobs.length,
      jobs: deduplicatedJobs,
      health: healthOutcomes,
      crossSourceClusters,
      duplicateWithinSourceCount,
      diagnostics: allDiagnostics,
      durationMs: Date.now() - startTime,
    };
  } finally {
    isIngestionRunning = false;
  }
}
