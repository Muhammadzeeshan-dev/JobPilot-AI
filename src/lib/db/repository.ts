import { sql, eq, and, inArray } from 'drizzle-orm';
import { getDb } from './index.ts';
import { jobSources, jobs } from './schema.ts';
import type {
  SyncRepository,
  SeedSource,
  ExistingJobSummary,
} from '../sync/types.ts';
import type { IngestedJob, SourceHealthOutcome } from '../ingestion/types.ts';

/**
 * Production Drizzle PostgreSQL repository for feed synchronization.
 * Operates only when a valid DATABASE_URL is provided in the runtime environment.
 */
export class DrizzleSyncRepository implements SyncRepository {
  async ensureSource(seed: SeedSource): Promise<number> {
    const db = getDb();

    const result = await db
      .insert(jobSources)
      .values({
        name: seed.name,
        slug: seed.slug,
        baseUrl: seed.baseUrl,
        feedUrl: seed.feedUrl,
        pollIntervalMinutes: seed.pollIntervalMinutes,
      })
      .onConflictDoUpdate({
        target: [jobSources.slug],
        set: {
          name: seed.name,
          baseUrl: seed.baseUrl,
          feedUrl: seed.feedUrl,
          pollIntervalMinutes: seed.pollIntervalMinutes,
          updatedAt: sql`now()`,
        },
      })
      .returning({ id: jobSources.id });

    return result[0].id;
  }

  async findSourceBySlug(slug: string): Promise<number | null> {
    const db = getDb();

    const rows = await db
      .select({ id: jobSources.id })
      .from(jobSources)
      .where(eq(jobSources.slug, slug))
      .limit(1);

    return rows[0]?.id ?? null;
  }

  async updateSourceHealth(health: SourceHealthOutcome): Promise<void> {
    const db = getDb();

    await db
      .update(jobSources)
      .set({
        lastPolledAt: health.timestamp,
        lastSuccessAt: health.isSuccess ? health.timestamp : undefined,
        errorCount: health.isSuccess ? 0 : sql`${jobSources.errorCount} + 1`,
        lastErrorMessage: health.errorMessage ?? null,
        updatedAt: sql`now()`,
      })
      .where(eq(jobSources.slug, health.sourceSlug));
  }

  async findJobBySourceKey(
    sourceId: number,
    sourceJobId: string
  ): Promise<ExistingJobSummary | null> {
    const db = getDb();

    const rows = await db
      .select({
        id: jobs.id,
        sourceId: jobs.sourceId,
        sourceJobId: jobs.sourceJobId,
        contentHash: jobs.contentHash,
        title: jobs.title,
        company: jobs.company,
        lastSeenAt: jobs.lastSeenAt,
        discoveredAt: jobs.discoveredAt,
        isActive: jobs.isActive,
        salarySnippet: jobs.salarySnippet,
        publishedAt: jobs.publishedAt,
        description: jobs.description,
      })
      .from(jobs)
      .where(and(eq(jobs.sourceId, sourceId), eq(jobs.sourceJobId, sourceJobId)))
      .limit(1);

    return rows[0] ?? null;
  }

  async findExistingSourceJobIds(sourceId: number, sourceJobIds: string[]): Promise<Set<string>> {
    if (sourceJobIds.length === 0) return new Set();
    const db = getDb();
    const existing = new Set<string>();
    const chunkSize = 100;

    for (let i = 0; i < sourceJobIds.length; i += chunkSize) {
      const chunk = sourceJobIds.slice(i, i + chunkSize);
      const rows = await db
        .select({ sourceJobId: jobs.sourceJobId })
        .from(jobs)
        .where(and(eq(jobs.sourceId, sourceId), inArray(jobs.sourceJobId, chunk)));

      for (const r of rows) {
        existing.add(r.sourceJobId);
      }
    }

    return existing;
  }

  async findActiveJobsBySource(sourceId: number): Promise<ExistingJobSummary[]> {
    const db = getDb();

    return await db
      .select({
        id: jobs.id,
        sourceId: jobs.sourceId,
        sourceJobId: jobs.sourceJobId,
        contentHash: jobs.contentHash,
        title: jobs.title,
        company: jobs.company,
        lastSeenAt: jobs.lastSeenAt,
        discoveredAt: jobs.discoveredAt,
        isActive: jobs.isActive,
        salarySnippet: jobs.salarySnippet,
        publishedAt: jobs.publishedAt,
      })
      .from(jobs)
      .where(and(eq(jobs.sourceId, sourceId), eq(jobs.isActive, true)));
  }

  async upsertJob(
    job: IngestedJob,
    sourceId: number
  ): Promise<{ action: 'inserted' | 'updated' | 'unchanged'; jobId: number }> {
    const db = getDb();

    const result = await db
      .insert(jobs)
      .values({
        sourceId,
        sourceJobId: job.sourceJobId,
        title: job.title,
        normalizedTitle: job.normalizedTitle,
        company: job.company,
        normalizedCompany: job.normalizedCompany,
        location: job.location,
        isRemote: job.isRemote,
        eligibilityStatus: job.eligibilityStatus,
        eligibilityConfidence: job.eligibilityConfidence,
        eligibilityReasons: JSON.stringify(job.eligibilityReasons),
        eligibilityEvidence: JSON.stringify(job.eligibilityEvidence),
        jobType: job.jobType,
        url: job.url,
        canonicalUrl: job.canonicalUrl,
        description: job.description,
        salarySnippet: job.salarySnippet,
        contentHash: job.contentHash,
        publishedAt: job.publishedAt,
      })
      .onConflictDoUpdate({
        target: [jobs.sourceId, jobs.sourceJobId],
        set: {
          lastSeenAt: sql`now()`,
          isActive: true,
          closedAt: null,
          url: sql`excluded.url`,
          canonicalUrl: sql`excluded.canonical_url`,
          // Coalesce: Never overwrite existing non-null fields with null
          salarySnippet: sql`COALESCE(excluded.salary_snippet, ${jobs.salarySnippet})`,
          description: sql`COALESCE(excluded.description, ${jobs.description})`,
          publishedAt: sql`COALESCE(excluded.published_at, ${jobs.publishedAt})`,
          eligibilityStatus: sql`excluded.eligibility_status`,
          eligibilityConfidence: sql`excluded.eligibility_confidence`,
          eligibilityReasons: sql`excluded.eligibility_reasons`,
          eligibilityEvidence: sql`excluded.eligibility_evidence`,
          updatedAt: sql`now()`,
        },
      })
      .returning({
        id: jobs.id,
        isInserted: sql<boolean>`(xmax = 0)`,
      });

    const action = result[0].isInserted ? 'inserted' : 'updated';
    return { action, jobId: result[0].id };
  }

  async closeJobs(jobIds: number[], _reason: string): Promise<number> {
    if (jobIds.length === 0) return 0;
    const db = getDb();

    const result = await db
      .update(jobs)
      .set({
        isActive: false,
        closedAt: sql`now()`,
        updatedAt: sql`now()`,
      })
      .where(inArray(jobs.id, jobIds))
      .returning({ id: jobs.id });

    return result.length;
  }
}
