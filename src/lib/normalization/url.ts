import { createHash } from 'crypto';

/**
 * Known marketing, analytics, and affiliate tracking parameters to strip.
 * Meaningful job routing parameters (gh_jid, jobId, reqId, board, etc.) are strictly PRESERVED.
 */
const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'utm_id',
  'ref',
  'ref_src',
  'referrer',
  'fbclid',
  'gclid',
  'twclid',
  'msclkid',
  'mc_eid',
  '_hsenc',
  '_hsmi',
  's_kwcid',
  'trk',
  'midToken',
  'from_source',
]);

export interface NormalizedUrlResult {
  rawUrl: string;
  canonicalUrl: string;
  urlHash: string; // SHA-256 of canonical URL
  hostname: string;
  isValid: boolean;
  error?: string;
}

/**
 * Strictly verifies whether a URL uses a safe web protocol (http: or https:).
 * Rejects javascript:, data:, file:, and empty or malformed strings.
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!/^https?:\/\//i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Conservatively normalizes a job application/listing URL.
 *
 * Rules:
 * 1. Rejects unsafe protocols (javascript:, data:, file:). Only http: and https: are allowed.
 * 2. Strips known tracking parameters without altering meaningful job requisition identifiers.
 * 3. Lowercases hostname, removes default ports (:80, :443), and strips trailing slash from non-root paths.
 * 4. Sorts remaining query parameters deterministically by key for consistent hashing.
 * 5. Computes a deterministic SHA-256 hash.
 */
export function normalizeJobUrl(rawUrl: string): NormalizedUrlResult {
  if (!rawUrl || typeof rawUrl !== 'string' || rawUrl.trim() === '') {
    return {
      rawUrl: rawUrl ?? '',
      canonicalUrl: '',
      urlHash: '',
      hostname: '',
      isValid: false,
      error: 'Empty or invalid URL string provided',
    };
  }

  const trimmed = rawUrl.trim();

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      rawUrl: trimmed,
      canonicalUrl: trimmed,
      urlHash: createHash('sha256').update(trimmed).digest('hex'),
      hostname: '',
      isValid: false,
      error: 'Malformed URL could not be parsed by standard URL API',
    };
  }

  // Protocol validation: only http: and https: are permissible
  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'http:' && protocol !== 'https:') {
    return {
      rawUrl: trimmed,
      canonicalUrl: '',
      urlHash: '',
      hostname: parsed.hostname,
      isValid: false,
      error: `Unsafe or unsupported protocol: "${protocol}". Only http: and https: are allowed.`,
    };
  }

  // Canonicalize hostname (lowercase, strip trailing dot)
  let hostname = parsed.hostname.toLowerCase();
  if (hostname.endsWith('.')) {
    hostname = hostname.slice(0, -1);
  }

  // Remove default port numbers
  let port = parsed.port;
  if ((protocol === 'http:' && port === '80') || (protocol === 'https:' && port === '443')) {
    port = '';
  }

  // Normalize path: strip trailing slash unless it is root '/'
  let pathname = parsed.pathname;
  if (pathname.length > 1 && pathname.endsWith('/')) {
    pathname = pathname.slice(0, -1);
  }

  // Filter tracking parameters while preserving job requisition parameters
  const remainingParams: [string, string][] = [];
  parsed.searchParams.forEach((value, key) => {
    const keyLower = key.toLowerCase();
    if (!TRACKING_QUERY_PARAMS.has(keyLower)) {
      remainingParams.push([key, value]);
    }
  });

  // Sort query parameters deterministically by key, then value
  remainingParams.sort((a, b) => {
    const keyCompare = a[0].localeCompare(b[0]);
    if (keyCompare !== 0) return keyCompare;
    return a[1].localeCompare(b[1]);
  });

  const searchParams = new URLSearchParams();
  for (const [key, value] of remainingParams) {
    searchParams.append(key, value);
  }

  const queryString = searchParams.toString();
  const hostWithPort = port ? `${hostname}:${port}` : hostname;
  const canonicalUrl = `${protocol}//${hostWithPort}${pathname}${queryString ? `?${queryString}` : ''}`;

  const urlHash = createHash('sha256').update(canonicalUrl).digest('hex');

  return {
    rawUrl: trimmed,
    canonicalUrl,
    urlHash,
    hostname,
    isValid: true,
  };
}
