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

interface ArbeitnowRawItem {
  slug?: string;
  company_name?: string;
  title?: string;
  description?: string;
  remote?: boolean;
  url?: string;
  tags?: string[];
  job_types?: string[];
  location?: string;
  created_at?: number | string;
}

interface ArbeitnowEnvelope {
  data?: ArbeitnowRawItem[];
  links?: { next?: string };
}

export class ArbeitnowAdapter implements JobFeedAdapter {
  readonly slug = 'arbeitnow';
  readonly name = 'Arbeitnow';
  readonly baseUrl = 'https://www.arbeitnow.com';
  readonly endpoint = 'https://www.arbeitnow.com/api/job-board-api';

  async fetchJobs(options: AdapterFetchOptions = {}): Promise<AdapterFetchResult> {
    const fetchRes = await safeFetchJson<ArbeitnowEnvelope>(this.endpoint, {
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
        errorMessage: fetchRes.error ?? 'Failed to retrieve Arbeitnow feed',
        durationMs: fetchRes.durationMs,
        totalFetched: 0,
        validParsed: 0,
        skippedMalformed: 0,
        timestamp,
      };

      return { jobs: [], health, diagnostics: [fetchRes.error ?? 'Network/HTTP error'] };
    }

    if (!fetchRes.data.data || !Array.isArray(fetchRes.data.data)) {
      const health: SourceHealthOutcome = {
        sourceSlug: this.slug,
        isSuccess: false,
        httpStatus: fetchRes.status,
        errorCount: 1,
        errorMessage: 'Arbeitnow payload missing "data" array',
        durationMs: fetchRes.durationMs,
        totalFetched: 0,
        validParsed: 0,
        skippedMalformed: 1,
        timestamp,
      };

      return { jobs: [], health, diagnostics: ['Missing "data" array in response envelope'] };
    }

    const items = fetchRes.data.data;
    const jobs: IngestedJob[] = [];
    let skippedMalformed = 0;

    for (let i = 0; i < items.length; i++) {
      const raw = items[i];

      if (!raw || typeof raw !== 'object') {
        skippedMalformed++;
        continue;
      }

      const title = (raw.title ?? '').trim();
      const company = (raw.company_name ?? '').trim();
      const listingUrl = (raw.url ?? '').trim();

      if (!title || !company || !listingUrl || !isSafeHttpUrl(listingUrl)) {
        skippedMalformed++;
        diagnostics.push(`Item at index ${i} skipped: missing required title, company_name, or valid HTTP(S) url`);
        continue;
      }

      const externalId = (raw.slug ?? '').trim() || null;
      const location = (raw.location ?? '').trim() || null;
      const description = (raw.description ?? '').trim() || null;
      const tags = Array.isArray(raw.tags) ? raw.tags : [];
      const jobTypes = Array.isArray(raw.job_types) ? raw.job_types : [];
      const combinedTags = [...tags, ...jobTypes];

      // Parse publication date from unix timestamp (seconds)
      let publishedAt: Date | null = null;
      const maxFutureDate = Date.now() + 86400000 * 2;
      if (raw.created_at) {
        const epochSeconds = Number(raw.created_at);
        if (!isNaN(epochSeconds) && epochSeconds > 0) {
          const parsed = new Date(epochSeconds * 1000);
          if (!isNaN(parsed.getTime()) && parsed.getTime() > 0 && parsed.getTime() <= maxFutureDate) {
            publishedAt = parsed;
          }
        }
      }

      // Respect remote boolean; if undefined, check location/tags
      const isRemote =
        typeof raw.remote === 'boolean'
          ? raw.remote
          : /remote/i.test(location ?? '') || tags.some((t) => /remote/i.test(t));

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
        isRemote,
        eligibilityStatus: eligibility.status,
        eligibilityConfidence: eligibility.confidence,
        eligibilityReasons: eligibility.reasons,
        eligibilityEvidence: eligibility.evidence as unknown as Record<string, unknown>,
        jobType: jobTypes[0] ?? null,
        url: fingerprint.canonicalUrl || listingUrl,
        canonicalUrl: fingerprint.canonicalUrl,
        description,
        salarySnippet: null, // Arbeitnow free API does not structure salary fields
        contentHash: fingerprint.contentHash,
        publishedAt,
        attribution: {
          sourceName: this.name,
          sourceSlug: this.slug,
          sourceUrl: this.baseUrl,
          listingUrl,
          attributionText: 'Discovered via Arbeitnow (arbeitnow.com)',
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
