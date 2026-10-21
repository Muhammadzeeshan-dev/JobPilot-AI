import type { EligibilityStatus } from '../normalization/eligibility.ts';

export interface JobAttribution {
  sourceName: string;
  sourceSlug: string;
  sourceUrl: string;
  listingUrl: string;
  attributionText: string;
}

export interface IngestedJob {
  sourceSlug: string;
  sourceJobId: string; // Strictly non-null deterministic identifier
  title: string;
  normalizedTitle: string;
  company: string;
  normalizedCompany: string;
  location: string | null;
  isRemote: boolean;
  eligibilityStatus: EligibilityStatus;
  eligibilityConfidence: number;
  eligibilityReasons: string[];
  eligibilityEvidence: Record<string, unknown>;
  jobType: string | null;
  url: string;
  canonicalUrl: string;
  description: string | null;
  salarySnippet: string | null;
  contentHash: string;
  publishedAt: Date | null; // Nullable; never synthesized
  attribution: JobAttribution;
}

export interface SourceHealthOutcome {
  sourceSlug: string;
  isSuccess: boolean;
  httpStatus?: number;
  errorCount: number;
  errorMessage?: string;
  durationMs: number;
  totalFetched: number;
  validParsed: number;
  skippedMalformed: number;
  timestamp: Date;
}

export interface AdapterFetchOptions {
  timeoutMs?: number;
  maxRetries?: number;
  customFetch?: typeof fetch;
}

export interface AdapterFetchResult {
  jobs: IngestedJob[];
  health: SourceHealthOutcome;
  diagnostics: string[];
}

export interface JobFeedAdapter {
  readonly slug: string;
  readonly name: string;
  readonly baseUrl: string;
  readonly endpoint: string;
  fetchJobs(options?: AdapterFetchOptions): Promise<AdapterFetchResult>;
}
