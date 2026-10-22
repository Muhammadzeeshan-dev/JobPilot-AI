import { eq, and, sql, desc, or, ilike } from 'drizzle-orm';
import { getDb } from './index.ts';
import { jobs, jobSources } from './schema.ts';

export interface JobFilterOptions {
  q?: string;
  source?: string;
  remote?: string;
  eligibility?: string;
  sort?: string;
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
 * Strips HTML tags and excessive whitespace to produce a safe, clean excerpt.
 */
export function cleanDescriptionExcerpt(raw: string | null | undefined, maxLength = 220): string | null {
  if (!raw || typeof raw !== 'string') return null;

  const stripped = raw
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&rsquo;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\s+/g, ' ')
    .trim();

  if (!stripped) return null;
  if (stripped.length <= maxLength) return stripped;
  return stripped.slice(0, maxLength).trimEnd() + '...';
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
 */
export async function getDashboardJobs(options: JobFilterOptions = {}): Promise<DashboardJobsResult> {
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

    // 2. Source filter by slug
    if (options.source && options.source !== 'all' && options.source.trim()) {
      conditions.push(eq(jobSources.slug, options.source.trim()));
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

    // Order by calculation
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

    const mappedJobs: DashboardJobItem[] = rows.map((r) => ({
      id: r.id,
      sourceJobId: r.sourceJobId,
      title: r.title,
      company: r.company,
      location: r.location,
      isRemote: r.isRemote,
      jobType: r.jobType,
      url: r.url,
      canonicalUrl: r.canonicalUrl,
      descriptionExcerpt: cleanDescriptionExcerpt(r.description),
      salarySnippet: r.salarySnippet,
      publishedAt: r.publishedAt ? new Date(r.publishedAt) : null,
      discoveredAt: new Date(r.discoveredAt),
      lastSeenAt: new Date(r.lastSeenAt),
      eligibilityStatus: (['confirmed', 'likely', 'unknown', 'not_eligible'].includes(r.eligibilityStatus)
        ? r.eligibilityStatus
        : 'unknown') as DashboardJobItem['eligibilityStatus'],
      eligibilityConfidence: r.eligibilityConfidence,
      eligibilityReasons: parseReasons(r.eligibilityReasons),
      sourceName: r.sourceName ?? 'External Feed',
      sourceSlug: r.sourceSlug ?? 'unknown',
    }));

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
      description: r.description,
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
