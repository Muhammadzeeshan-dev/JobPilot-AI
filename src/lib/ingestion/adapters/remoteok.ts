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

interface RemoteOkRawItem {
  id?: string | number;
  slug?: string;
  epoch?: number | string;
  date?: string;
  company?: string;
  position?: string;
  tags?: string[];
  description?: string;
  location?: string;
  url?: string;
  apply_url?: string;
  salary_min?: number | string;
  salary_max?: number | string;
  legal?: string;
}

export class RemoteOkAdapter implements JobFeedAdapter {
  readonly slug = 'remoteok';
  readonly name = 'RemoteOK';
  readonly baseUrl = 'https://remoteok.com';
  readonly endpoint = 'https://remoteok.com/api';

  async fetchJobs(options: AdapterFetchOptions = {}): Promise<AdapterFetchResult> {
    const fetchRes = await safeFetchJson<unknown[]>(this.endpoint, {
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
        errorMessage: fetchRes.error ?? 'Failed to retrieve RemoteOK feed',
        durationMs: fetchRes.durationMs,
        totalFetched: 0,
        validParsed: 0,
        skippedMalformed: 0,
        timestamp,
      };

      return { jobs: [], health, diagnostics: [fetchRes.error ?? 'Network/HTTP error'] };
    }

    if (!Array.isArray(fetchRes.data)) {
      const health: SourceHealthOutcome = {
        sourceSlug: this.slug,
        isSuccess: false,
        httpStatus: fetchRes.status,
        errorCount: 1,
        errorMessage: 'RemoteOK payload was not an array',
        durationMs: fetchRes.durationMs,
        totalFetched: 0,
        validParsed: 0,
        skippedMalformed: 1,
        timestamp,
      };

      return { jobs: [], health, diagnostics: ['Root payload is not an array'] };
    }

    const items = fetchRes.data as RemoteOkRawItem[];
    const jobs: IngestedJob[] = [];
    let skippedMalformed = 0;

    for (let i = 0; i < items.length; i++) {
      const raw = items[i];

      // RemoteOK API injects legal terms/disclaimer as the first element
      if (i === 0 && (raw.legal || !raw.position || !raw.company)) {
        continue;
      }

      if (!raw || typeof raw !== 'object') {
        skippedMalformed++;
        continue;
      }

      const title = (raw.position ?? '').trim();
      const company = (raw.company ?? '').trim();
      const listingUrl = (raw.url ?? raw.apply_url ?? '').trim();

      // Required field validation & URL safety check
      if (!title || !company || !listingUrl || !isSafeHttpUrl(listingUrl)) {
        skippedMalformed++;
        diagnostics.push(`Item at index ${i} skipped: missing required title, company, or valid HTTP(S) URL`);
        continue;
      }

      const externalId = raw.id ? String(raw.id).trim() : null;
      const location = (raw.location ?? '').trim() || null;
      const description = (raw.description ?? '').trim() || null;
      const tags = Array.isArray(raw.tags) ? raw.tags : [];

      // Parse publication date: check ISO date string first, then unix epoch
      let publishedAt: Date | null = null;
      const maxFutureDate = Date.now() + 86400000 * 2; // Allow up to 48 hours in future for timezone shifts
      if (raw.date) {
        const parsed = new Date(raw.date);
        if (!isNaN(parsed.getTime()) && parsed.getTime() > 0 && parsed.getTime() <= maxFutureDate) {
          publishedAt = parsed;
        }
      }
      if (!publishedAt && raw.epoch) {
        const epochNum = Number(raw.epoch);
        if (!isNaN(epochNum) && epochNum > 0) {
          // Check if epoch is in seconds or milliseconds
          const parsed = new Date(epochNum > 1e11 ? epochNum : epochNum * 1000);
          if (!isNaN(parsed.getTime()) && parsed.getTime() > 0 && parsed.getTime() <= maxFutureDate) {
            publishedAt = parsed;
          }
        }
      }

      // Format salary snippet if present
      let salarySnippet: string | null = null;
      if (raw.salary_min || raw.salary_max) {
        const min = raw.salary_min ? `$${Number(raw.salary_min).toLocaleString()}` : '';
        const max = raw.salary_max ? `$${Number(raw.salary_max).toLocaleString()}` : '';
        if (min && max) salarySnippet = `${min} - ${max} USD/yr`;
        else if (min) salarySnippet = `From ${min} USD/yr`;
        else if (max) salarySnippet = `Up to ${max} USD/yr`;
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
        rawTags: tags,
      });

      jobs.push({
        sourceSlug: this.slug,
        sourceJobId: fingerprint.sourceJobId,
        title,
        normalizedTitle: fingerprint.normalizedTitle,
        company,
        normalizedCompany: fingerprint.normalizedCompany,
        location,
        isRemote: true, // RemoteOK is strictly a remote board
        eligibilityStatus: eligibility.status,
        eligibilityConfidence: eligibility.confidence,
        eligibilityReasons: eligibility.reasons,
        eligibilityEvidence: eligibility.evidence as unknown as Record<string, unknown>,
        jobType: tags.find((t) => /full[-\s]?time|contract|part[-\s]?time|internship/i.test(t)) ?? null,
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
          attributionText: 'Discovered via RemoteOK (remoteok.com)',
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
