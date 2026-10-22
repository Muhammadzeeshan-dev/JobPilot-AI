import type {
  SyncRepository,
  SeedSource,
  ExistingJobSummary,
} from './types.ts';
import type { IngestedJob, SourceHealthOutcome } from '../ingestion/types.ts';

interface StoredJob extends ExistingJobSummary {
  url: string;
  canonicalUrl: string;
  jobType: string | null;
  eligibilityStatus: string;
  eligibilityConfidence: number;
}

export class MockSyncRepository implements SyncRepository {
  private nextSourceId = 1;
  private nextJobId = 1;

  public sources = new Map<string, { id: number; seed: SeedSource; health?: SourceHealthOutcome }>();
  public jobs = new Map<number, StoredJob>();

  // Diagnostic spy counters for verification
  public insertCalls = 0;
  public updateCalls = 0;
  public closeCalls = 0;
  public simulateFailureOnSlug?: string;
  public simulateFailureOnJobIds?: Set<string>;
  public simulateFindActiveJobsFailure = false;

  async ensureSource(seed: SeedSource): Promise<number> {
    const existing = this.sources.get(seed.slug);
    if (existing) {
      return existing.id;
    }
    const id = this.nextSourceId++;
    this.sources.set(seed.slug, { id, seed });
    return id;
  }

  async findSourceBySlug(slug: string): Promise<number | null> {
    const existing = this.sources.get(slug);
    return existing ? existing.id : null;
  }

  async updateSourceHealth(health: SourceHealthOutcome): Promise<void> {
    const existing = this.sources.get(health.sourceSlug);
    if (existing) {
      existing.health = health;
    }
  }

  async findJobBySourceKey(sourceId: number, sourceJobId: string): Promise<ExistingJobSummary | null> {
    for (const job of this.jobs.values()) {
      if (job.sourceId === sourceId && job.sourceJobId === sourceJobId) {
        return job;
      }
    }
    return null;
  }

  async findExistingSourceJobIds(sourceId: number, sourceJobIds: string[]): Promise<Set<string>> {
    const existing = new Set<string>();
    const targetSet = new Set(sourceJobIds);
    for (const job of this.jobs.values()) {
      if (job.sourceId === sourceId && targetSet.has(job.sourceJobId)) {
        existing.add(job.sourceJobId);
      }
    }
    return existing;
  }

  async findActiveJobsBySource(sourceId: number): Promise<ExistingJobSummary[]> {
    if (this.simulateFindActiveJobsFailure) {
      throw new Error('Simulated database query failure in findActiveJobsBySource');
    }
    const results: ExistingJobSummary[] = [];
    for (const job of this.jobs.values()) {
      if (job.sourceId === sourceId && job.isActive) {
        results.push(job);
      }
    }
    return results;
  }

  async upsertJob(
    job: IngestedJob,
    sourceId: number
  ): Promise<{ action: 'inserted' | 'updated' | 'unchanged'; jobId: number }> {
    if (
      this.simulateFailureOnSlug === job.sourceSlug ||
      (this.simulateFailureOnJobIds && this.simulateFailureOnJobIds.has(job.sourceJobId))
    ) {
      throw new Error(`Simulated database write failure for job: ${job.sourceJobId}`);
    }

    const existing = await this.findJobBySourceKey(sourceId, job.sourceJobId);

    if (existing) {
      this.updateCalls++;
      const stored = this.jobs.get(existing.id)!;

      // Update freshness timestamps and reactivate
      stored.lastSeenAt = new Date();
      stored.isActive = true;

      // Preserve existing non-null fields when incoming is null
      if (job.salarySnippet) {
        stored.salarySnippet = job.salarySnippet;
      }
      if (job.publishedAt && !stored.publishedAt) {
        stored.publishedAt = job.publishedAt;
      }
      if (job.description) {
        stored.description = job.description;
      }

      return { action: 'updated', jobId: stored.id };
    }

    this.insertCalls++;
    const id = this.nextJobId++;
    const newRecord: StoredJob = {
      id,
      sourceId,
      sourceJobId: job.sourceJobId,
      contentHash: job.contentHash,
      title: job.title,
      company: job.company,
      lastSeenAt: new Date(),
      discoveredAt: new Date(),
      isActive: true,
      salarySnippet: job.salarySnippet,
      publishedAt: job.publishedAt,
      description: job.description,
      url: job.url,
      canonicalUrl: job.canonicalUrl,
      jobType: job.jobType,
      eligibilityStatus: job.eligibilityStatus,
      eligibilityConfidence: job.eligibilityConfidence,
    };

    this.jobs.set(id, newRecord);
    return { action: 'inserted', jobId: id };
  }

  async closeJobs(jobIds: number[], _reason: string): Promise<number> {
    let count = 0;
    for (const id of jobIds) {
      const stored = this.jobs.get(id);
      if (stored && stored.isActive) {
        stored.isActive = false;
        count++;
      }
    }
    this.closeCalls += count;
    return count;
  }
}
