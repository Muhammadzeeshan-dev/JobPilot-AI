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
import { isPakistanLocation } from '../../matching/pakistan.ts';

export type AtsProviderType = 'greenhouse' | 'lever';

export interface AtsBoardTarget {
  readonly provider: AtsProviderType;
  readonly token: string;
  readonly companyName: string;
  readonly baseUrl: string;
  readonly endpoint: string;
}

export interface PakistanTechAtsFetchOptions extends AdapterFetchOptions {
  targets?: AtsBoardTarget[];
}

interface GreenhouseRawJob {
  id?: number | string;
  title?: string;
  absolute_url?: string;
  updated_at?: string;
  first_published?: string;
  company_name?: string;
  location?: {
    name?: string;
  };
  content?: string;
}

interface GreenhouseEnvelope {
  jobs?: GreenhouseRawJob[];
}

interface LeverRawJob {
  id?: string;
  text?: string;
  hostedUrl?: string;
  applyUrl?: string;
  createdAt?: number;
  descriptionPlain?: string;
  description?: string;
  descriptionBody?: string;
  country?: string;
  workplaceType?: string;
  categories?: {
    commitment?: string;
    department?: string;
    location?: string;
    team?: string;
    allLocations?: string[];
  };
}

/**
 * Verified, officially supported open ATS boards with active engineering centers in Pakistan.
 * Uses public, unauthenticated, zero-scraping REST endpoints.
 */
export const DEFAULT_ATS_TARGETS: readonly AtsBoardTarget[] = [
  {
    provider: 'greenhouse',
    token: 'joblogic',
    companyName: 'Joblogic',
    baseUrl: 'https://joblogic.com',
    endpoint: 'https://boards-api.greenhouse.io/v1/boards/joblogic/jobs?content=true',
  },
  {
    provider: 'greenhouse',
    token: 'careem',
    companyName: 'Careem',
    baseUrl: 'https://careem.com',
    endpoint: 'https://boards-api.greenhouse.io/v1/boards/careem/jobs?content=true',
  },
  {
    provider: 'lever',
    token: 'packagex',
    companyName: 'PackageX',
    baseUrl: 'https://packagex.com',
    endpoint: 'https://api.lever.co/v0/postings/packagex?mode=json',
  },
];

/**
 * Pakistan Tech ATS Adapter
 * Ingests authentic domestic Pakistani and Pakistan-eligible remote engineering vacancies
 * from top tech employers using official public ATS APIs (Greenhouse & Lever).
 *
 * Guarantees:
 * - 0% unauthorized web scraping, CAPTCHA bypasses, or headless browsers.
 * - Filters for genuine Pakistan locations and confirmed/likely eligible remote roles.
 * - Isolates target failures so one offline ATS board never breaks the remaining pipeline.
 */
export class PakistanTechAtsAdapter implements JobFeedAdapter {
  readonly slug = 'pakistan-tech-ats';
  readonly name = 'Pakistan Tech ATS';
  readonly baseUrl = 'https://boards-api.greenhouse.io';
  readonly endpoint = 'https://boards-api.greenhouse.io/v1/boards/joblogic/jobs?content=true';

  async fetchJobs(options: PakistanTechAtsFetchOptions = {}): Promise<AdapterFetchResult> {
    const targets = options.targets && options.targets.length > 0
      ? options.targets
      : DEFAULT_ATS_TARGETS;

    const timestamp = new Date();
    const allJobs: IngestedJob[] = [];
    const diagnostics: string[] = [];
    let totalFetched = 0;
    let skippedMalformed = 0;
    let successfulTargets = 0;
    let failedTargets = 0;
    let lastHttpStatus = 200;
    let totalDurationMs = 0;
    const maxFutureDate = Date.now() + 86400000 * 2;

    for (const target of targets) {
      if (target.provider === 'greenhouse') {
        const fetchRes = await safeFetchJson<GreenhouseEnvelope>(target.endpoint, {
          timeoutMs: options.timeoutMs ?? 10000,
          maxRetries: options.maxRetries ?? 2,
          customFetch: options.customFetch,
        });

        totalDurationMs += fetchRes.durationMs;
        lastHttpStatus = fetchRes.status;

        if (!fetchRes.ok || !fetchRes.data) {
          failedTargets++;
          diagnostics.push(`Target [${target.companyName} - Greenhouse] failed: ${fetchRes.error ?? 'HTTP error'}`);
          continue;
        }

        if (!Array.isArray(fetchRes.data.jobs)) {
          failedTargets++;
          skippedMalformed++;
          diagnostics.push(`Target [${target.companyName} - Greenhouse] payload missing "jobs" array`);
          continue;
        }

        successfulTargets++;
        const rawJobs = fetchRes.data.jobs;
        totalFetched += rawJobs.length;

        for (let i = 0; i < rawJobs.length; i++) {
          const raw = rawJobs[i];
          if (!raw || typeof raw !== 'object') {
            skippedMalformed++;
            continue;
          }

          const title = (raw.title ?? '').trim();
          const listingUrl = (raw.absolute_url ?? '').trim();
          const company = (raw.company_name ?? target.companyName).trim();
          const rawId = raw.id != null ? String(raw.id).trim() : '';

          if (!title || !listingUrl || !isSafeHttpUrl(listingUrl)) {
            skippedMalformed++;
            diagnostics.push(`[${target.companyName}] Item at index ${i} skipped: missing title or valid HTTP(S) url`);
            continue;
          }

          const location = (raw.location?.name ?? '').trim() || null;
          const description = (raw.content ?? '').trim() || null;
          const isRemote =
            /remote/i.test(location ?? '') ||
            /remote/i.test(title);

          const eligibility = evaluatePakistanEligibility({
            title,
            location,
            description,
            rawTags: [],
          });

          const isPakistan = isPakistanLocation(location);
          const isEligibleRemote = isRemote && (eligibility.status === 'confirmed' || eligibility.status === 'likely');

          // Strict boundary filter: retain domestic Pakistani vacancies and verified Pakistan-eligible remote roles
          if (!isPakistan && !isEligibleRemote) {
            continue;
          }

          // Parse published timestamp safely (never synthesize)
          let publishedAt: Date | null = null;
          const rawDateStr = raw.first_published || raw.updated_at;
          if (rawDateStr) {
            const parsed = new Date(rawDateStr);
            if (!isNaN(parsed.getTime()) && parsed.getTime() > 0 && parsed.getTime() <= maxFutureDate) {
              publishedAt = parsed;
            }
          }

          const externalJobId = rawId ? `gh-${target.token}-${rawId}` : null;
          const fingerprint = generateJobFingerprint({
            company,
            title,
            url: listingUrl,
            externalJobId,
            location,
          });

          allJobs.push({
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
            jobType: null,
            url: fingerprint.canonicalUrl || listingUrl,
            canonicalUrl: fingerprint.canonicalUrl,
            description,
            salarySnippet: null,
            contentHash: fingerprint.contentHash,
            publishedAt,
            attribution: {
              sourceName: this.name,
              sourceSlug: this.slug,
              sourceUrl: target.baseUrl,
              listingUrl,
              attributionText: `Discovered via ${target.companyName} (${this.name})`,
            },
          });
        }
      } else if (target.provider === 'lever') {
        const fetchRes = await safeFetchJson<LeverRawJob[]>(target.endpoint, {
          timeoutMs: options.timeoutMs ?? 10000,
          maxRetries: options.maxRetries ?? 2,
          customFetch: options.customFetch,
        });

        totalDurationMs += fetchRes.durationMs;
        lastHttpStatus = fetchRes.status;

        if (!fetchRes.ok || !fetchRes.data) {
          failedTargets++;
          diagnostics.push(`Target [${target.companyName} - Lever] failed: ${fetchRes.error ?? 'HTTP error'}`);
          continue;
        }

        if (!Array.isArray(fetchRes.data)) {
          failedTargets++;
          skippedMalformed++;
          diagnostics.push(`Target [${target.companyName} - Lever] payload is not an array`);
          continue;
        }

        successfulTargets++;
        const rawJobs = fetchRes.data;
        totalFetched += rawJobs.length;

        for (let i = 0; i < rawJobs.length; i++) {
          const raw = rawJobs[i];
          if (!raw || typeof raw !== 'object') {
            skippedMalformed++;
            continue;
          }

          const title = (raw.text ?? '').trim();
          const listingUrl = (raw.hostedUrl ?? raw.applyUrl ?? '').trim();
          const company = target.companyName.trim();
          const rawId = (raw.id ?? '').trim();

          if (!title || !listingUrl || !isSafeHttpUrl(listingUrl)) {
            skippedMalformed++;
            diagnostics.push(`[${target.companyName}] Item at index ${i} skipped: missing text/title or valid HTTP(S) url`);
            continue;
          }

          const location = (raw.categories?.location ?? '').trim() || null;
          const description = (raw.description ?? raw.descriptionBody ?? raw.descriptionPlain ?? '').trim() || null;
          const isRemote =
            raw.workplaceType === 'remote' ||
            /remote/i.test(location ?? '') ||
            /remote/i.test(title);

          const eligibility = evaluatePakistanEligibility({
            title,
            location,
            description,
            rawTags: raw.categories?.department ? [raw.categories.department] : [],
          });

          const isPakistan = isPakistanLocation(location) || (raw.country ?? '').toUpperCase() === 'PK';
          const isEligibleRemote = isRemote && (eligibility.status === 'confirmed' || eligibility.status === 'likely');

          if (!isPakistan && !isEligibleRemote) {
            continue;
          }

          let publishedAt: Date | null = null;
          if (raw.createdAt && typeof raw.createdAt === 'number') {
            const parsed = new Date(raw.createdAt);
            if (!isNaN(parsed.getTime()) && parsed.getTime() > 0 && parsed.getTime() <= maxFutureDate) {
              publishedAt = parsed;
            }
          }

          const externalJobId = rawId ? `lever-${target.token}-${rawId}` : null;
          const fingerprint = generateJobFingerprint({
            company,
            title,
            url: listingUrl,
            externalJobId,
            location,
          });

          allJobs.push({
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
            jobType: (raw.categories?.commitment ?? '').trim() || null,
            url: fingerprint.canonicalUrl || listingUrl,
            canonicalUrl: fingerprint.canonicalUrl,
            description,
            salarySnippet: null,
            contentHash: fingerprint.contentHash,
            publishedAt,
            attribution: {
              sourceName: this.name,
              sourceSlug: this.slug,
              sourceUrl: target.baseUrl,
              listingUrl,
              attributionText: `Discovered via ${target.companyName} (${this.name})`,
            },
          });
        }
      } else {
        diagnostics.push(`Unsupported ATS provider: ${(target as AtsBoardTarget).provider}`);
      }
    }

    const isSuccess = successfulTargets > 0 || targets.length === 0;
    const health: SourceHealthOutcome = {
      sourceSlug: this.slug,
      isSuccess,
      httpStatus: lastHttpStatus,
      errorCount: failedTargets,
      errorMessage: isSuccess
        ? undefined
        : `All ${targets.length} Pakistan ATS targets failed to respond`,
      durationMs: totalDurationMs,
      totalFetched,
      validParsed: allJobs.length,
      skippedMalformed,
      timestamp,
    };

    return { jobs: allJobs, health, diagnostics };
  }
}
