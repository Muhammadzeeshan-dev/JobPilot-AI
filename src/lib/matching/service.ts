import type { CandidateProfileData } from '../profile/types.ts';
import type {
  JobForFitEvaluation,
  FitEvaluationResult,
} from './types.ts';
import { calculateJobFitScore, determinePakistanPriorityTier, isPakistanLocation } from './engine.ts';

export { determinePakistanPriorityTier, isPakistanLocation };

export interface JobWithFitEvaluation<T extends JobForFitEvaluation = JobForFitEvaluation> {
  job: T;
  fitEvaluation: FitEvaluationResult;
}

export interface MatchingRankingOptions {
  sort?: string;
  minFit?: number;
  page?: number;
  pageSize?: number;
}

export interface RankedJobsResult<T extends JobForFitEvaluation = JobForFitEvaluation> {
  rankedJobs: JobWithFitEvaluation<T>[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

/**
 * Evaluates candidate fit for a single job posting using the deterministic matching engine.
 */
export function evaluateJobCandidateFit<T extends JobForFitEvaluation>(
  job: T,
  profile: CandidateProfileData
): JobWithFitEvaluation<T> {
  const fitEvaluation = calculateJobFitScore(job, profile);
  return {
    job,
    fitEvaluation,
  };
}

/**
 * Deterministically compares two evaluated jobs for 'best_match' ordering:
 * 1. Primary: Pakistan-First Location Tier (Tier 1 Domestic > Tier 2 Remote Confirmed > Tier 3 Remote Likely > Tier 4 Unknown > Tier 5 Ineligible).
 * 2. Secondary: Overall fit score descending (highest skill/role fit first within tier).
 * 3. Tertiary: Publication freshness descending (publishedAt with fallback to discoveredAt, nulls last).
 * 4. Stable Tie-breaker: Stable Job ID descending.
 */
export function compareJobsForBestMatch<
  TA extends JobForFitEvaluation & { id?: number; publishedAt?: Date | null; discoveredAt?: Date } = JobForFitEvaluation & { id?: number; publishedAt?: Date | null; discoveredAt?: Date },
  TB extends JobForFitEvaluation & { id?: number; publishedAt?: Date | null; discoveredAt?: Date } = TA
>(a: JobWithFitEvaluation<TA>, b: JobWithFitEvaluation<TB>): number {
  // 1. Primary: Pakistan Priority Tier (Tier 1 < Tier 2 < Tier 3 < Tier 4 < Tier 5)
  const tierA = a.fitEvaluation?.pakistanTier ?? determinePakistanPriorityTier(a.job);
  const tierB = b.fitEvaluation?.pakistanTier ?? determinePakistanPriorityTier(b.job);

  if (tierA !== tierB) {
    return tierA - tierB;
  }

  // 2. Secondary: Overall fit score descending within the priority tier
  if (b.fitEvaluation.overallScore !== a.fitEvaluation.overallScore) {
    return b.fitEvaluation.overallScore - a.fitEvaluation.overallScore;
  }

  // 3. Tertiary: Freshness descending (publishedAt preferred; fallback to discoveredAt)
  const timeA = a.job.publishedAt instanceof Date
    ? a.job.publishedAt.getTime()
    : a.job.discoveredAt instanceof Date
    ? a.job.discoveredAt.getTime()
    : 0;

  const timeB = b.job.publishedAt instanceof Date
    ? b.job.publishedAt.getTime()
    : b.job.discoveredAt instanceof Date
    ? b.job.discoveredAt.getTime()
    : 0;

  if (timeB !== timeA) {
    return timeB - timeA;
  }

  // 4. Stable Tie-breaker: Job ID descending
  const idA = typeof a.job.id === 'number' ? a.job.id : 0;
  const idB = typeof b.job.id === 'number' ? b.job.id : 0;
  return idB - idA;
}

/**
 * Server-side matching & ranking service.
 * Evaluates a collection of candidate jobs against a candidate profile,
 * applies fit filtering and deterministic ranking when requested,
 * and returns paginated, explainable results without leaking full catalog to browser.
 */
export function rankJobsByFit<
  T extends JobForFitEvaluation & { id?: number; publishedAt?: Date | null; discoveredAt?: Date }
>(
  jobs: T[],
  profile: CandidateProfileData,
  options: MatchingRankingOptions = {}
): RankedJobsResult<T> {
  const page = Math.max(1, Number(options.page) || 1);
  const pageSize = Math.min(50, Math.max(5, Number(options.pageSize) || 20));

  // 1. Calculate fit evaluation for all matching candidate jobs
  let evaluated: JobWithFitEvaluation<T>[] = jobs.map((job) =>
    evaluateJobCandidateFit(job, profile)
  );

  // 2. Filter by minimum fit threshold if specified
  if (typeof options.minFit === 'number' && options.minFit > 0) {
    const threshold = options.minFit;
    evaluated = evaluated.filter((item) => item.fitEvaluation.overallScore >= threshold);
  }

  // 3. Sort if best_match is requested
  if (options.sort === 'best_match') {
    evaluated.sort(compareJobsForBestMatch);
  }

  // 3. Paginate
  const totalCount = evaluated.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const offset = (page - 1) * pageSize;
  const paginated = evaluated.slice(offset, offset + pageSize);

  return {
    rankedJobs: paginated,
    totalCount,
    page,
    pageSize,
    totalPages,
  };
}
