import { createHash } from 'crypto';
import { normalizeCompanyName, normalizeJobTitle } from './text.ts';
import { normalizeJobUrl } from './url.ts';

export interface FingerprintInputs {
  company: string;
  title: string;
  url: string;
  externalJobId?: string | null;
  location?: string | null;
}

export interface FingerprintResult {
  sourceJobId: string;
  normalizedCompany: string;
  normalizedTitle: string;
  canonicalUrl: string;
  contentHash: string;
}

/**
 * Computes deterministic identifiers and similarity fingerprints for a job posting.
 *
 * Principles:
 * 1. `sourceJobId` is guaranteed to be NON-NULL. If the external provider lacks an ID,
 *    it deterministically falls back to a prefixed SHA-256 hash of the canonical URL.
 * 2. `contentHash` captures employer + title + canonical host/path to identify cross-posted
 *    duplicates across multiple feeds.
 * 3. Separate requisition numbers or different ATS paths at the same company produce
 *    distinct content hashes, preventing false deduplication of separate vacancies.
 */
export function generateJobFingerprint(inputs: FingerprintInputs): FingerprintResult {
  const normalizedCompany = normalizeCompanyName(inputs.company);
  const normalizedTitle = normalizeJobTitle(inputs.title);
  const urlResult = normalizeJobUrl(inputs.url);

  const canonicalUrl = urlResult.canonicalUrl || inputs.url.trim();

  // 1. Determine Source Job ID (strictly non-null)
  let sourceJobId = (inputs.externalJobId ?? '').trim();
  if (!sourceJobId) {
    // Deterministic fallback derived from canonical URL hash
    sourceJobId = `urlsha256:${urlResult.urlHash}`;
  }

  // 2. Compute Content Hash for cross-source similarity
  // We extract hostname + pathname to ignore query differences when assessing content identity
  let hostAndPath = canonicalUrl;
  try {
    const parsed = new URL(canonicalUrl);
    // Include query only if it contains requisition/job identifiers
    const meaningfulParams: string[] = [];
    ['gh_jid', 'jobid', 'id', 'reqid', 'requisitionid'].forEach((p) => {
      const val = parsed.searchParams.get(p);
      if (val) meaningfulParams.push(`${p}=${val}`);
    });
    const queryPart = meaningfulParams.length > 0 ? `?${meaningfulParams.sort().join('&')}` : '';
    hostAndPath = `${parsed.hostname.toLowerCase()}${parsed.pathname}${queryPart}`;
  } catch {
    // If URL parsing fails, hostAndPath remains canonicalUrl
  }

  const normalizedLocation = (inputs.location ?? '').toLowerCase().trim();

  const rawFingerprintString = [
    normalizedCompany,
    normalizedTitle,
    hostAndPath,
    normalizedLocation,
  ].join(':::');

  const contentHash = createHash('sha256').update(rawFingerprintString).digest('hex');

  return {
    sourceJobId,
    normalizedCompany,
    normalizedTitle,
    canonicalUrl,
    contentHash,
  };
}
