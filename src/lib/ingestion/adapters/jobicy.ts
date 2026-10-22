import type {
  JobFeedAdapter,
  AdapterFetchOptions,
  AdapterFetchResult,
  IngestedJob,
  SourceHealthOutcome,
} from '../types.ts';
import { safeFetchJson } from '../client.ts';
import { generateJobFingerprint } from '../../normalization/fingerprint.ts';
import { evaluatePakistanEligibility } from '../../normalization/eligibility.ts';
import { isSafeHttpUrl } from '../../normalization/url.ts';

interface JobicyRawItem {
  id?: number | string;
  url?: string;
  jobSlug?: string;
  jobTitle?: string;
  companyName?: string;
  jobIndustry?: string | string[];
  jobType?: string | string[];
  jobGeo?: string;
  jobLevel?: string;
  jobExcerpt?: string;
  jobDescription?: string;
  pubDate?: string;
  salaryMin?: number | string;
  salaryMax?: number | string;
  salaryCurrency?: string;
  salaryPeriod?: string;
}

interface JobicyEnvelope {
  apiVersion?: string;
  jobCount?: number;
  jobs?: JobicyRawItem[];
}

export class JobicyAdapter implements JobFeedAdapter {
  readonly slug = 'jobicy';
  readonly name = 'Jobicy';
  readonly baseUrl = 'https://jobicy.com';
  readonly endpoint = 'https://jobicy.com/api/v2/remote-jobs?count=50';

  async fetchJobs(options: AdapterFetchOptions = {}): Promise<AdapterFetchResult> {
    const fetchRes = await safeFetchJson<JobicyEnvelope>(this.endpoint, {
      timeoutMs: options.timeoutMs ?? 10000,
      maxRetries: options.maxRetries ?? 2,
      customFetch: options.customFetch,
    });

    const timestamp = new Date();
    const diagnostics: string[] = [];

    if (!fetchRes.ok || !fetchRes.data) {
      const health: SourceHealthOutcome = {
        sourceSlug: this.slug,
        isSuccess: false,
        httpStatus: fetchRes.status,
        errorCount: 1,
        errorMessage: fetchRes.error ?? 'Failed to retrieve Jobicy feed',
        durationMs: fetchRes.durationMs,
        totalFetched: 0,
        validParsed: 0,
        skippedMalformed: 0,
        timestamp,
      };

      return { jobs: [], health, diagnostics: [fetchRes.error ?? 'Network/HTTP error'] };
    }

    if (!fetchRes.data.jobs || !Array.isArray(fetchRes.data.jobs)) {
      const health: SourceHealthOutcome = {
        sourceSlug: this.slug,
        isSuccess: false,
        httpStatus: fetchRes.status,
        errorCount: 1,
        errorMessage: 'Jobicy payload missing "jobs" array',
        durationMs: fetchRes.durationMs,
        totalFetched: 0,
        validParsed: 0,
        skippedMalformed: 1,
        timestamp,
      };

      return { jobs: [], health, diagnostics: ['Missing "jobs" array in response envelope'] };
    }

    const items = fetchRes.data.jobs;
    const jobs: IngestedJob[] = [];
    let skippedMalformed = 0;

    for (let i = 0; i < items.length; i++) {
      const raw = items[i];

      if (!raw || typeof raw !== 'object') {
        skippedMalformed++;
        continue;
      }

      const title = (raw.jobTitle ?? '').trim();
      const company = (raw.companyName ?? '').trim();
      const listingUrl = (raw.url ?? '').trim();

      if (!title || !company || !listingUrl || !isSafeHttpUrl(listingUrl)) {
        skippedMalformed++;
        diagnostics.push(`Item at index ${i} skipped: missing required jobTitle, companyName, or valid HTTP(S) url`);
        continue;
      }

      const externalId = raw.id ? String(raw.id).trim() : null;
      const location = (raw.jobGeo ?? '').trim() || null;
      const description = (raw.jobDescription ?? raw.jobExcerpt ?? '').trim() || null;

      const industryTags = Array.isArray(raw.jobIndustry)
        ? raw.jobIndustry
        : raw.jobIndustry
          ? [raw.jobIndustry]
          : [];
      const typeTags = Array.isArray(raw.jobType) ? raw.jobType : raw.jobType ? [raw.jobType] : [];
      const combinedTags = [...industryTags, ...typeTags];

      // Parse pubDate
      let publishedAt: Date | null = null;
      const maxFutureDate = Date.now() + 86400000 * 2;
      if (raw.pubDate) {
        const parsed = new Date(raw.pubDate);
        if (!isNaN(parsed.getTime()) && parsed.getTime() > 0 && parsed.getTime() <= maxFutureDate) {
          publishedAt = parsed;
        }
      }

      // Format salary snippet
      let salarySnippet: string | null = null;
      if (raw.salaryMin || raw.salaryMax) {
        const currency = raw.salaryCurrency ?? 'USD';
        const period = raw.salaryPeriod ? `/${raw.salaryPeriod}` : '/yr';
        const min = raw.salaryMin ? `${raw.salaryMin}` : '';
        const max = raw.salaryMax ? `${raw.salaryMax}` : '';
        if (min && max) salarySnippet = `${min} - ${max} ${currency}${period}`;
        else if (min) salarySnippet = `From ${min} ${currency}${period}`;
        else if (max) salarySnippet = `Up to ${max} ${currency}${period}`;
      }

      // Run Phase 2A normalization & fingerprinting
      const fingerprint = generateJobFingerprint({
        company,
        title,
        url: listingUrl,
        externalJobId: externalId,
        location,
      });

      // Run Phase 2A conservative Pakistan eligibility classifier
      const eligibility = evaluatePakistanEligibility({
        title,
        location,
        description,
        rawTags: combinedTags,
      });

      jobs.push({
        sourceSlug: this.slug,
        sourceJobId: fingerprint.sourceJobId,
        title,
        normalizedTitle: fingerprint.normalizedTitle,
        company,
        normalizedCompany: fingerprint.normalizedCompany,
        location,
        isRemote: true, // Jobicy is strictly a remote board
        eligibilityStatus: eligibility.status,
        eligibilityConfidence: eligibility.confidence,
        eligibilityReasons: eligibility.reasons,
        eligibilityEvidence: eligibility.evidence as unknown as Record<string, unknown>,
        jobType: typeTags[0] ?? null,
        url: fingerprint.canonicalUrl || listingUrl,
        canonicalUrl: fingerprint.canonicalUrl,
        description,
        salarySnippet,
        contentHash: fingerprint.contentHash,
        publishedAt,
        attribution: {
          sourceName: this.name,
          sourceSlug: this.slug,
          sourceUrl: this.baseUrl,
          listingUrl,
          attributionText: 'Discovered via Jobicy (jobicy.com)',
        },
      });
    }

    const health: SourceHealthOutcome = {
      sourceSlug: this.slug,
      isSuccess: true,
      httpStatus: fetchRes.status,
      errorCount: 0,
      durationMs: fetchRes.durationMs,
      totalFetched: items.length,
      validParsed: jobs.length,
      skippedMalformed,
      timestamp,
    };

    return { jobs, health, diagnostics };
  }
}
