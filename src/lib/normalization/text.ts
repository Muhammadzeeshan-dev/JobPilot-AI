/**
 * Common legal company suffixes to strip when normalizing employer names.
 * Matches discrete whole-word tokens only at the end of the company name.
 */
const LEGAL_SUFFIXES = [
  'inc',
  'incorporated',
  'llc',
  'ltd',
  'limited',
  'corp',
  'corporation',
  'co',
  'company',
  'gmbh',
  'pvt',
  'pty',
  'sa',
  'ag',
  'srl',
  'bv',
  'nv',
];

const LEGAL_SUFFIXES_REGEX = new RegExp(
  `\\b(${LEGAL_SUFFIXES.join('|')})\\.?$`,
  'i'
);

/**
 * Normalizes employer/company names for consistent matching and hashing.
 * Example: "GitLab, Inc." -> "gitlab", "Automattic LLC" -> "automattic".
 */
export function normalizeCompanyName(company: string): string {
  if (!company || typeof company !== 'string') {
    return '';
  }

  let cleaned = company
    .toLowerCase()
    .replace(/[™®©]/g, '') // remove trademark symbols
    .replace(/[,;.]/g, ' ') // replace punctuation with spaces
    .replace(/\s+/g, ' ') // collapse multiple spaces
    .trim();

  // Strip trailing legal suffix if present
  cleaned = cleaned.replace(LEGAL_SUFFIXES_REGEX, '').trim();

  // Clean trailing punctuation again if any remained before the suffix
  cleaned = cleaned.replace(/[,;.\-&]+$/, '').trim();

  return cleaned;
}

/**
 * Patterns matching location tags, remote badges, or requisition IDs frequently
 * injected into job titles by job boards or feeds.
 */
const TITLE_TAG_PATTERNS = [
  /\[\s*remote[^\]]*\]/gi,
  /\(\s*remote[^\)]*\)/gi,
  /\[\s*100%\s*remote[^\]]*\]/gi,
  /\(\s*100%\s*remote[^\)]*\)/gi,
  /\[\s*worldwide[^\]]*\]/gi,
  /\(\s*worldwide[^\)]*\)/gi,
  /\[\s*work\s*from\s*home[^\]]*\]/gi,
  /\(\s*work\s*from\s*home[^\)]*\)/gi,
  /\[\s*req[-\s]?[0-9a-z]+\s*\]/gi, // e.g. [Req-12345]
  /\(\s*req[-\s]?[0-9a-z]+\s*\)/gi,
  /\[\s*job\s*id:[^\]]+\]/gi,
  /\(\s*job\s*id:[^\)]+\)/gi,
];

/**
 * Normalizes job titles by removing parenthetical/bracketed remote badges
 * and extraneous noise, while preserving core seniority, role, and domain specialization.
 *
 * Example: "[Remote] Senior Backend Engineer (Node/Go) - EMEA" ->
 *          "senior backend engineer (node/go) - emea"
 */
export function normalizeJobTitle(title: string): string {
  if (!title || typeof title !== 'string') {
    return '';
  }

  let cleaned = title.trim();

  // Strip location/badge prefixes and brackets
  for (const pattern of TITLE_TAG_PATTERNS) {
    cleaned = cleaned.replace(pattern, ' ');
  }

  // Strip leading "- ", "| ", or "/ "
  cleaned = cleaned.replace(/^[\s\-|/:]+/, '');

  // Lowercase and collapse whitespace
  cleaned = cleaned
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned;
}
