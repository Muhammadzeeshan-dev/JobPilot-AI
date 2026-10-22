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

/**
 * Standard dictionary of HTML named entities and their character equivalents.
 */
const HTML_NAMED_ENTITIES: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  '#39': "'",
  rsquo: "'",
  lsquo: "'",
  rdquo: '"',
  ldquo: '"',
  mdash: '—',
  ndash: '–',
  hellip: '...',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  euro: '€',
  pound: '£',
  cent: '¢',
  yen: '¥',
  deg: '°',
  plusmn: '±',
  times: '×',
  divide: '÷',
};

/**
 * Decodes all HTML entities (named, decimal, hex) in a string.
 * Supports multi-pass decoding for double-encoded entities (e.g. &amp;nbsp; -> &nbsp; -> ' ').
 */
export function decodeHtmlEntities(text: string): string {
  if (!text || typeof text !== 'string') return '';

  const decodePass = (str: string): string => {
    return str.replace(/&([a-zA-Z0-9#]+);/g, (match, entity) => {
      const lower = entity.toLowerCase();
      if (HTML_NAMED_ENTITIES[lower]) {
        return HTML_NAMED_ENTITIES[lower];
      }
      if (lower.startsWith('#x')) {
        try {
          const code = parseInt(lower.slice(2), 16);
          return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
        } catch {
          return '';
        }
      }
      if (lower.startsWith('#')) {
        try {
          const code = parseInt(lower.slice(1), 10);
          return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
        } catch {
          return '';
        }
      }
      return match;
    });
  };

  let decoded = decodePass(text);
  if (decoded.includes('&')) {
    decoded = decodePass(decoded);
  }
  return decoded;
}

const ENTITY_ENCODED_TAG_REGEX =
  /(?:&lt;|&amp;lt;)\/?(?:div|p|span|strong|b|em|i|u|s|h[1-6]|ul|ol|li|br|hr|a|table|tr|td|th|thead|tbody|section|article|header|footer|nav|aside|blockquote|figure|figcaption|pre|code|mark|small|sub|sup)\b/i;

const STANDARD_HTML_TAG_REGEX =
  /<\/?(?:div|p|span|strong|b|em|i|u|s|h[1-6]|ul|ol|li|br|hr|a|table|tr|td|th|thead|tbody|section|article|header|footer|nav|aside|blockquote|figure|figcaption|pre|code|mark|small|sub|sup|font|center|img|iframe|head|body|html)[^>]*>/gi;

/**
 * Transforms raw job description text (which may contain raw HTML, entity-encoded HTML,
 * or plain text) into clean, human-readable, formatted text.
 *
 * Principles:
 * 1. Safe: NEVER returns raw or unescaped HTML tags. Safe for direct display in React {text}.
 * 2. Structure-preserving: Maintains paragraphs, line breaks, headings, and bullet points.
 * 3. Entity-aware: Decodes named, numeric, and double-encoded HTML entities.
 * 4. Content-cleaning: Strips script, style, svg, and comment blocks entirely.
 * 5. Safe for plain text: Does not destroy existing clean plain text from other providers.
 */
export function formatJobDescription(raw: string | null | undefined): string {
  if (!raw || typeof raw !== 'string') return '';

  let text = raw.trim();
  if (!text) return '';

  // 1. Detect if entire HTML structure is entity-encoded (e.g. &lt;div, &lt;p, &lt;span, etc.)
  // Feeds like Arbeitnow provide pre-escaped HTML where tags are encoded as &lt;div...&gt;
  if (ENTITY_ENCODED_TAG_REGEX.test(text)) {
    text = text
      .replace(/&amp;lt;/gi, '<')
      .replace(/&amp;gt;/gi, '>')
      .replace(/&amp;quot;/gi, '"')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"');
  }

  // 2. Remove non-content elements: scripts, styles, noscript, svg, comments
  text = text
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, '')
    .replace(/<svg[^>]*>[\s\S]*?<\/svg>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '');

  // 3. Preserve structural boundaries: headings, paragraphs, lists, breaks
  text = text
    .replace(/<\/(?:h[1-6]|p|div|section|article|blockquote)>/gi, '\n\n')
    .replace(/<(?:h[1-6]|p|div|section|article|blockquote)[^>]*>/gi, '\n\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<hr\s*\/?>/gi, '\n\n---\n\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/?(?:ul|ol)[^>]*>/gi, '\n')
    .replace(/<\/?(?:tr)[^>]*>/gi, '\n')
    .replace(/<\/?(?:td|th)[^>]*>/gi, ' ');

  // 4. Format links: <a href="url">text</a> -> text (url) if informative
  text = text.replace(/<a\s+[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, (_, href, linkText) => {
    const cleanText = linkText.replace(/<[^>]+>/g, '').trim();
    const cleanHref = href.trim();
    if (!cleanText) return cleanHref;
    if (!cleanHref || cleanHref.startsWith('#') || cleanHref.startsWith('javascript:')) return cleanText;
    if (cleanText === cleanHref || cleanText.includes(cleanHref)) return cleanText;
    return `${cleanText} (${cleanHref})`;
  });

  // 5. Strip any remaining standard HTML tags
  text = text.replace(STANDARD_HTML_TAG_REGEX, '');

  // 6. Decode all HTML entities
  text = decodeHtmlEntities(text);

  // 7. Clean up whitespace and line breaks
  text = text
    .replace(/[^\S\r\n]+/g, ' ') // collapse horizontal spaces & tabs
    .replace(/^[^\S\r\n]+|[^\S\r\n]+$/gm, '') // trim each line
    .replace(/\n{3,}/g, '\n\n') // maximum 2 consecutive newlines
    .trim();

  return text;
}

/**
 * Strips HTML tags and excessive whitespace to produce a safe, clean excerpt
 * up to maxLength characters.
 */
export function cleanDescriptionExcerpt(raw: string | null | undefined, maxLength = 220): string | null {
  const formatted = formatJobDescription(raw);
  if (!formatted) return null;
  if (formatted.length <= maxLength) return formatted;
  return formatted.slice(0, maxLength).trimEnd() + '...';
}
