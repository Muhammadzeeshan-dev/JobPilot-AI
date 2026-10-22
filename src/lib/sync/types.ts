import type { IngestedJob, SourceHealthOutcome } from '../ingestion/types.ts';

export interface SeedSource {
  name: string;
  slug: string;
  baseUrl: string;
  feedUrl?: string;
  pollIntervalMinutes: number;
}

export interface ExistingJobSummary {
  id: number;
  sourceId: number | null;
  sourceJobId: string;
  contentHash: string;
  title: string;
  company: string;
  lastSeenAt: Date;
  discoveredAt: Date;
  isActive: boolean;
  salarySnippet?: string | null;
  publishedAt?: Date | null;
  description?: string | null;
}

export interface SyncConfig {
  dryRun?: boolean;
  gracePeriodDays?: number; // Days unobserved before eligible for closure (default: 14)
  minMissedPollsToClose?: number; // Consecutive polls unobserved before eligible for closure (default: 3)
  adapterSlugs?: string[];
  interAdapterDelayMs?: number;
}

export interface JobSyncActionPlan {
  action: 'insert' | 'update' | 'unchanged' | 'close' | 'in_grace';
  sourceSlug: string;
  sourceJobId: string;
  title: string;
  company: string;
  reason?: string;
}

export interface SyncStats {
  dryRun: boolean;
  totalFetched: number;
  insertedCount: number;
  updatedCount: number;
  unchangedCount: number;
  closedCount: number;
  inGraceCount: number;
  duplicateDroppedCount: number;
  sourceHealth: SourceHealthOutcome[];
  crossSourceClusters: Record<string, { count: number; sources: string[]; titles: string[] }>;
  actionPlan: JobSyncActionPlan[];
  diagnostics: string[];
  durationMs: number;
}

/**
 * Abstract repository interface decoupling the synchronization logic from
 * direct database connections. Enables comprehensive local testing with zero live credentials.
 */
export interface SyncRepository {
  ensureSource(seed: SeedSource): Promise<number>;
  findSourceBySlug?(slug: string): Promise<number | null>;
  updateSourceHealth(health: SourceHealthOutcome): Promise<void>;
  findJobBySourceKey(sourceId: number, sourceJobId: string): Promise<ExistingJobSummary | null>;
  findExistingSourceJobIds?(sourceId: number, sourceJobIds: string[]): Promise<Set<string>>;
  findActiveJobsBySource(sourceId: number): Promise<ExistingJobSummary[]>;
  upsertJob(
    job: IngestedJob,
    sourceId: number
  ): Promise<{ action: 'inserted' | 'updated' | 'unchanged'; jobId: number }>;
  closeJobs(jobIds: number[], reason: string): Promise<number>;
}
