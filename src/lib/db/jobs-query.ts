import { eq, and, sql, desc, or, ilike } from 'drizzle-orm';
import { getDb } from './index.ts';
import { jobs, jobSources } from './schema.ts';
import { formatJobDescription, cleanDescriptionExcerpt } from '../normalization/text.ts';
import type { FitEvaluationResult } from '../matching/types.ts';
import type { CandidateProfileData } from '../profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../profile/types.ts';
import { getCandidateProfile } from '../profile/service.ts';
import { calculateJobFitScore } from '../matching/engine.ts';
import { rankJobsByFit } from '../matching/service.ts';

export { formatJobDescription, cleanDescriptionExcerpt };

export interface JobFilterOptions {
  q?: string;
  source?: string;
  remote?: string;
  eligibility?: string;
  sort?: string;
  minFit?: string | number;
  page?: number;
  pageSize?: number;
}

export interface DashboardJobItem {
  id: number;
  sourceJobId: string;
  title: string;
  company: string;
  location: string | null;
  isRemote: boolean;
  jobType: string | null;
  url: string;
  canonicalUrl: string;
  description?: string | null;
  descriptionExcerpt: string | null;
  salarySnippet: string | null;
  publishedAt: Date | null;
  discoveredAt: Date;
  lastSeenAt: Date;
  eligibilityStatus: 'confirmed' | 'likely' | 'unknown' | 'not_eligible';
  eligibilityConfidence: number;
  eligibilityReasons: string[];
  sourceName: string;
  sourceSlug: string;
  fitEvaluation?: FitEvaluationResult;
}

export interface DashboardJobsResult {
  jobs: DashboardJobItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  error?: string;
}

export interface DashboardStatsResult {
  totalActiveJobs: number;
  recentDiscoveredCount: number;
  bySource: { name: string; slug: string; count: number }[];
  byEligibility: { status: string; count: number }[];
  sourcesHealth: {
    id: number;
    name: string;
    slug: string;
    isActive: boolean;
    lastPolledAt: Date | null;
    lastSuccessAt: Date | null;
    errorCount: number;
    lastErrorMessage: string | null;
  }[];
  error?: string;
}


/**
 * Safely parses JSON array of strings, returning fallback if invalid.
 */
function parseReasons(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((item) => String(item));
    }
  } catch {
    // fallback if non-JSON string
    return [raw];
  }
  return [];
}

/**
 * Retrieves paginated active jobs matching filter criteria from Neon PostgreSQL.
 * Strictly read-only; parameter-safe via Drizzle query builder.
 * When sort === 'best_match', ranks the entire filtered catalog on the server
 * before slicing for pagination.
 */
export async function getDashboardJobs(
  options: JobFilterOptions = {},
  candidateProfile?: CandidateProfileData
): Promise<DashboardJobsResult> {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(50, Math.max(5, Number(options.pageSize) || 20));
  const offset = (page - 1) * pageSize;

  try {
    const db = getDb();

    // Build conditions array
    const conditions = [eq(jobs.isActive, true)];

    // 1. Text search across title or company
    if (options.q && options.q.trim()) {
      const term = `%${options.q.trim()}%`;
      conditions.push(
        or(
          ilike(jobs.title, term),
          ilike(jobs.company, term),
          ilike(jobs.normalizedTitle, term),
          ilike(jobs.normalizedCompany, term)
        )!
      );
    }

    // 2. Source filter by slug (subquery allows index scan without join during candidate scan)
    if (options.source && options.source !== 'all' && options.source.trim()) {
      conditions.push(
        eq(
          jobs.sourceId,
          sql<number>`(SELECT id FROM ${jobSources} WHERE ${jobSources.slug} = ${options.source.trim()} LIMIT 1)`
        )
      );
    }

    // 3. Remote filter
    if (options.remote === 'true') {
      conditions.push(eq(jobs.isRemote, true));
    } else if (options.remote === 'false') {
      conditions.push(eq(jobs.isRemote, false));
    }

    // 4. Eligibility filter
    if (
      options.eligibility &&
      options.eligibility !== 'all' &&
      ['confirmed', 'likely', 'unknown', 'not_eligible'].includes(options.eligibility)
    ) {
      conditions.push(eq(jobs.eligibilityStatus, options.eligibility));
    }

    const whereClause = and(...conditions);

    // Resolve profile if needed for fit scoring
    let profile = candidateProfile;

    // Parse minimum fit threshold if specified (e.g. 70, 80, 90)
    const minFitNum = typeof options.minFit === 'string' ? parseInt(options.minFit, 10) : Number(options.minFit);
    const minFit = !Number.isNaN(minFitNum) && minFitNum > 0 ? minFitNum : undefined;

    // --- CASE A: Server-Side Fit-Driven Processing (Best Match or Min-Fit Threshold) ---
    if (options.sort === 'best_match' || (minFit !== undefined && minFit > 0)) {
      if (!profile) {
        try {
          profile = await getCandidateProfile();
        } catch {
          profile = DEFAULT_CANDIDATE_PROFILE;
        }
      }

      // Extract candidate target role keywords to prioritize high-fit vacancies into Stage 1 candidate pool
      const roleTerms = (profile.preferredRoles ?? [])
        .map((r) => r.trim().toLowerCase())
        .filter((r) => r.length > 1);

      const targetTerms = Array.from(
        new Set([...roleTerms, 'software', 'engineer', 'developer', 'frontend', 'backend', 'full stack'])
      );

      const relevanceConditions = targetTerms.map(
        (term) => or(
          ilike(jobs.title, `%${term}%`),
          ilike(jobs.normalizedTitle, `%${term}%`)
        )!
      );

      const candidateOrderBy = sql`
        CASE
          -- Bucket 0: Physical Pakistan domestic listings (always prioritized into candidate intake)
          WHEN ${jobs.location} ILIKE '%pakistan%' 
            OR ${jobs.location} ILIKE '%lahore%' 
            OR ${jobs.location} ILIKE '%karachi%' 
            OR ${jobs.location} ILIKE '%islamabad%'
            OR ${jobs.location} ILIKE '%rawalpindi%'
            OR ${jobs.location} ILIKE '%faisalabad%'
            OR ${jobs.location} ILIKE '%peshawar%'
            OR ${jobs.location} ILIKE '%sindh%' THEN 0
          -- Bucket 1: Target role-relevant engineering vacancies (matches profile target roles or tech terms)
          WHEN ${or(...relevanceConditions)} THEN 1
          -- Bucket 2: Non-relevant or general vacancies
          ELSE 2
        END ASC,
        CASE
          -- Sub-priority within bucket: confirmed > likely > unknown > not_eligible
          WHEN ${jobs.eligibilityStatus} = 'confirmed' THEN 0
          WHEN ${jobs.eligibilityStatus} = 'likely' THEN 1
          WHEN ${jobs.eligibilityStatus} = 'unknown' THEN 2
          ELSE 3
        END ASC,
        ${jobs.publishedAt} DESC NULLS LAST,
        ${jobs.discoveredAt} DESC,
        ${jobs.id} DESC
      `;

      // Stage 1: Fast lean candidate scan fetching strictly the 10 metadata & snippet fields needed for ranking.
      // Bounded to 250 high-relevance candidates for sub-2s execution over serverless HTTP without network timeouts.
      const candidateRows = await db
        .select({
          id: jobs.id,
          title: jobs.title,
          company: jobs.company,
          location: jobs.location,
          isRemote: jobs.isRemote,
          jobType: jobs.jobType,
          publishedAt: jobs.publishedAt,
          discoveredAt: jobs.discoveredAt,
          eligibilityStatus: jobs.eligibilityStatus,
          descriptionSnippet: sql<string>`substring(${jobs.description} from 1 for 1000)`,
        })
        .from(jobs)
        .where(whereClause)
        .orderBy(candidateOrderBy)
        .limit(250);

      // Stage 2: Rank and/or filter candidate pool using deterministic matching service
      const rankedResult = rankJobsByFit(
        candidateRows.map((r) => ({
          ...r,
          description: r.descriptionSnippet,
          eligibilityStatus: (['confirmed', 'likely', 'unknown', 'not_eligible'].includes(r.eligibilityStatus)
            ? r.eligibilityStatus
            : 'unknown') as DashboardJobItem['eligibilityStatus'],
          publishedAt: r.publishedAt ? new Date(r.publishedAt) : null,
          discoveredAt: new Date(r.discoveredAt),
        })),
        profile,
        { sort: options.sort, minFit, page, pageSize }
      );

      // Stage 3: Hydrate ONLY the <=20 paginated items with full metadata and full description
      const paginatedIds = rankedResult.rankedJobs.map((r) => r.job.id).filter(Boolean);
      const fullHydratedMap = new Map<
        number,
        {
          sourceJobId: string;
          url: string;
          canonicalUrl: string;
          description: string | null;
          salarySnippet: string | null;
          lastSeenAt: Date;
          eligibilityConfidence: number;
          eligibilityReasons: string | null;
          sourceName: string;
          sourceSlug: string;
        }
      >();

      if (paginatedIds.length > 0) {
        try {
          const hydratedRows = await db
            .select({
              id: jobs.id,
              sourceJobId: jobs.sourceJobId,
              url: jobs.url,
              canonicalUrl: jobs.canonicalUrl,
              description: jobs.description,
              salarySnippet: jobs.salarySnippet,
              lastSeenAt: jobs.lastSeenAt,
              eligibilityConfidence: jobs.eligibilityConfidence,
              eligibilityReasons: jobs.eligibilityReasons,
              sourceName: jobSources.name,
              sourceSlug: jobSources.slug,
            })
            .from(jobs)
            .leftJoin(jobSources, eq(jobs.sourceId, jobSources.id))
            .where(sql`${jobs.id} IN (${sql.join(paginatedIds.map((id) => sql`${id}`), sql`, `)})`);

          for (const row of hydratedRows) {
            fullHydratedMap.set(row.id, {
              sourceJobId: row.sourceJobId,
              url: row.url,
              canonicalUrl: row.canonicalUrl,
              description: row.description,
              salarySnippet: row.salarySnippet,
              lastSeenAt: row.lastSeenAt ? new Date(row.lastSeenAt) : new Date(),
              eligibilityConfidence: row.eligibilityConfidence,
              eligibilityReasons: row.eligibilityReasons,
              sourceName: row.sourceName ?? 'External Feed',
              sourceSlug: row.sourceSlug ?? 'unknown',
            });
          }
        } catch (hydrateErr) {
          console.warn('Fallback: could not hydrate full details for paginated items:', hydrateErr);
        }
      }

      // Stage 4: Map only the paginated items to DashboardJobItem with full formatted descriptions
      const mappedJobs: DashboardJobItem[] = rankedResult.rankedJobs.map(({ job: r, fitEvaluation }) => {
        const full = fullHydratedMap.get(r.id);
        const rawDesc = full?.description ?? r.descriptionSnippet;
        return {
          id: r.id,
          sourceJobId: full?.sourceJobId ?? String(r.id),
          title: r.title,
          company: r.company,
          location: r.location,
          isRemote: r.isRemote,
          jobType: r.jobType,
          url: full?.url ?? '',
          canonicalUrl: full?.canonicalUrl ?? full?.url ?? '',
          description: formatJobDescription(rawDesc),
          descriptionExcerpt: cleanDescriptionExcerpt(rawDesc, 220),
          salarySnippet: full?.salarySnippet ?? null,
          publishedAt: r.publishedAt,
          discoveredAt: r.discoveredAt,
          lastSeenAt: full?.lastSeenAt ?? r.discoveredAt,
          eligibilityStatus: r.eligibilityStatus,
          eligibilityConfidence: full?.eligibilityConfidence ?? 0,
          eligibilityReasons: parseReasons(full?.eligibilityReasons),
          sourceName: full?.sourceName ?? 'External Feed',
          sourceSlug: full?.sourceSlug ?? 'unknown',
          fitEvaluation,
        };
      });

      return {
        jobs: mappedJobs,
        totalCount: rankedResult.totalCount,
        page: rankedResult.page,
        pageSize: rankedResult.pageSize,
        totalPages: rankedResult.totalPages,
      };
    }

    // --- CASE B: Standard SQL Pagination (newest, discovered, verified) ---
    let orderByClause;
    switch (options.sort) {
      case 'discovered':
        orderByClause = desc(jobs.discoveredAt);
        break;
      case 'verified':
        orderByClause = desc(jobs.lastSeenAt);
        break;
      case 'newest':
      default:
        // Prioritize actual published_at with NULLS LAST, fallback to discovered_at
        orderByClause = sql`${jobs.publishedAt} DESC NULLS LAST, ${jobs.discoveredAt} DESC`;
        break;
    }

    // Run total count and rows query
    const [countResult, rows] = await Promise.all([
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(jobs)
        .leftJoin(jobSources, eq(jobs.sourceId, jobSources.id))
        .where(whereClause),
      db
        .select({
          id: jobs.id,
          sourceJobId: jobs.sourceJobId,
          title: jobs.title,
          company: jobs.company,
          location: jobs.location,
          isRemote: jobs.isRemote,
          jobType: jobs.jobType,
          url: jobs.url,
          canonicalUrl: jobs.canonicalUrl,
          description: jobs.description,
          salarySnippet: jobs.salarySnippet,
          publishedAt: jobs.publishedAt,
          discoveredAt: jobs.discoveredAt,
          lastSeenAt: jobs.lastSeenAt,
          eligibilityStatus: jobs.eligibilityStatus,
          eligibilityConfidence: jobs.eligibilityConfidence,
          eligibilityReasons: jobs.eligibilityReasons,
          sourceName: jobSources.name,
          sourceSlug: jobSources.slug,
        })
        .from(jobs)
        .leftJoin(jobSources, eq(jobs.sourceId, jobSources.id))
        .where(whereClause)
        .orderBy(orderByClause)
        .limit(pageSize)
        .offset(offset),
    ]);

    const totalCount = countResult[0]?.count ?? 0;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

    // Calculate fit score for the 20 paginated items if profile is available
    const activeProfile = profile ?? DEFAULT_CANDIDATE_PROFILE;

    const mappedJobs: DashboardJobItem[] = rows.map((r) => {
      const eligibilityStatus = (['confirmed', 'likely', 'unknown', 'not_eligible'].includes(r.eligibilityStatus)
        ? r.eligibilityStatus
        : 'unknown') as DashboardJobItem['eligibilityStatus'];

      const fitEvaluation = calculateJobFitScore(
        {
          id: r.id,
          title: r.title,
          company: r.company,
          location: r.location,
          isRemote: r.isRemote,
          jobType: r.jobType,
          description: r.description,
          eligibilityStatus,
        },
        activeProfile
      );

      return {
        id: r.id,
        sourceJobId: r.sourceJobId,
        title: r.title,
        company: r.company,
        location: r.location,
        isRemote: r.isRemote,
        jobType: r.jobType,
        url: r.url,
        canonicalUrl: r.canonicalUrl,
        description: formatJobDescription(r.description),
        descriptionExcerpt: cleanDescriptionExcerpt(r.description, 220),
        salarySnippet: r.salarySnippet,
        publishedAt: r.publishedAt ? new Date(r.publishedAt) : null,
        discoveredAt: new Date(r.discoveredAt),
        lastSeenAt: new Date(r.lastSeenAt),
        eligibilityStatus,
        eligibilityConfidence: r.eligibilityConfidence,
        eligibilityReasons: parseReasons(r.eligibilityReasons),
        sourceName: r.sourceName ?? 'External Feed',
        sourceSlug: r.sourceSlug ?? 'unknown',
        fitEvaluation,
      };
    });

    return {
      jobs: mappedJobs,
      totalCount,
      page,
      pageSize,
      totalPages,
    };
  } catch (err) {
    console.error('getDashboardJobs query error:', err instanceof Error ? err.message : String(err));
    return {
      jobs: [],
      totalCount: 0,
      page: 1,
      pageSize,
      totalPages: 1,
      error: 'Unable to query jobs from database. Please verify database connectivity.',
    };
  }
}

/**
 * Retrieves aggregate summary statistics across all persisted records.
 */
export async function getDashboardStats(): Promise<DashboardStatsResult> {
  try {
    const db = getDb();

    // 1. Total active jobs & jobs discovered in last 24h
    const [counts, bySourceRows, byEligRows, sources] = await Promise.all([
      db
        .select({
          totalActive: sql<number>`count(*)::int`,
          recent24h: sql<number>`count(CASE WHEN ${jobs.discoveredAt} >= now() - interval '24 hours' THEN 1 END)::int`,
        })
        .from(jobs)
        .where(eq(jobs.isActive, true)),

      db
        .select({
          slug: jobSources.slug,
          name: jobSources.name,
          count: sql<number>`count(*)::int`,
        })
        .from(jobs)
        .innerJoin(jobSources, eq(jobs.sourceId, jobSources.id))
        .where(eq(jobs.isActive, true))
        .groupBy(jobSources.slug, jobSources.name)
        .orderBy(desc(sql`count(*)`)),

      db
        .select({
          status: jobs.eligibilityStatus,
          count: sql<number>`count(*)::int`,
        })
        .from(jobs)
        .where(eq(jobs.isActive, true))
        .groupBy(jobs.eligibilityStatus),

      db
        .select({
          id: jobSources.id,
          name: jobSources.name,
          slug: jobSources.slug,
          isActive: jobSources.isActive,
          lastPolledAt: jobSources.lastPolledAt,
          lastSuccessAt: jobSources.lastSuccessAt,
          errorCount: jobSources.errorCount,
          lastErrorMessage: jobSources.lastErrorMessage,
        })
        .from(jobSources)
        .orderBy(jobSources.id),
    ]);

    return {
      totalActiveJobs: counts[0]?.totalActive ?? 0,
      recentDiscoveredCount: counts[0]?.recent24h ?? 0,
      bySource: bySourceRows.map((r) => ({
        name: r.name,
        slug: r.slug,
        count: r.count,
      })),
      byEligibility: byEligRows.map((r) => ({
        status: r.status,
        count: r.count,
      })),
      sourcesHealth: sources.map((s) => ({
        id: s.id,
        name: s.name,
        slug: s.slug,
        isActive: s.isActive,
        lastPolledAt: s.lastPolledAt ? new Date(s.lastPolledAt) : null,
        lastSuccessAt: s.lastSuccessAt ? new Date(s.lastSuccessAt) : null,
        errorCount: s.errorCount,
        lastErrorMessage: s.lastErrorMessage,
      })),
    };
  } catch (err) {
    console.error('getDashboardStats query error:', err instanceof Error ? err.message : String(err));
    return {
      totalActiveJobs: 0,
      recentDiscoveredCount: 0,
      bySource: [],
      byEligibility: [],
      sourcesHealth: [],
      error: 'Unable to retrieve statistics from database.',
    };
  }
}

export interface CompleteJobDetails extends DashboardJobItem {
  description: string | null;
}

/**
 * Retrieves complete job details by ID, including the un-truncated full description
 * for application tailoring and inspection.
 */
export async function getJobDetailsById(id: number): Promise<CompleteJobDetails | null> {
  try {
    const db = getDb();
    const rows = await db
      .select({
        id: jobs.id,
        sourceJobId: jobs.sourceJobId,
        title: jobs.title,
        company: jobs.company,
        location: jobs.location,
        isRemote: jobs.isRemote,
        jobType: jobs.jobType,
        url: jobs.url,
        canonicalUrl: jobs.canonicalUrl,
        description: jobs.description,
        descriptionExcerpt: sql<string>`left(${jobs.description}, 220)`,
        salarySnippet: jobs.salarySnippet,
        publishedAt: jobs.publishedAt,
        discoveredAt: jobs.discoveredAt,
        lastSeenAt: jobs.lastSeenAt,
        eligibilityStatus: jobs.eligibilityStatus,
        eligibilityConfidence: jobs.eligibilityConfidence,
        eligibilityReasons: jobs.eligibilityReasons,
        sourceName: jobSources.name,
        sourceSlug: jobSources.slug,
      })
      .from(jobs)
      .innerJoin(jobSources, eq(jobs.sourceId, jobSources.id))
      .where(eq(jobs.id, id))
      .limit(1);

    if (rows.length === 0) return null;
    const r = rows[0];

    return {
      id: r.id,
      sourceJobId: r.sourceJobId,
      title: r.title,
      company: r.company,
      location: r.location,
      isRemote: r.isRemote,
      jobType: r.jobType,
      url: r.url,
      canonicalUrl: r.canonicalUrl,
      description: formatJobDescription(r.description),
      descriptionExcerpt: cleanDescriptionExcerpt(r.description, 220),
      salarySnippet: r.salarySnippet,
      publishedAt: r.publishedAt ? new Date(r.publishedAt) : null,
      discoveredAt: new Date(r.discoveredAt),
      lastSeenAt: new Date(r.lastSeenAt),
      eligibilityStatus: (['confirmed', 'likely', 'unknown', 'not_eligible'].includes(r.eligibilityStatus)
        ? r.eligibilityStatus
        : 'unknown') as DashboardJobItem['eligibilityStatus'],
      eligibilityConfidence: r.eligibilityConfidence,
      eligibilityReasons: parseReasons(r.eligibilityReasons),
      sourceName: r.sourceName,
      sourceSlug: r.sourceSlug,
    };
  } catch (err) {
    console.error(`getJobDetailsById query error for ID ${id}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}
