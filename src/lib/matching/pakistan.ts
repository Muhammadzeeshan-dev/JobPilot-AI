import type { JobForFitEvaluation } from './types.ts';

/**
 * Pakistan Priority Tier:
 * Tier 1: Jobs explicitly located in Pakistan (domestic vacancies in Karachi, Lahore, Islamabad, etc.)
 * Tier 2: Remote vacancies explicitly verified open to applicants in Pakistan (confirmed eligibility)
 * Tier 3: Other potentially eligible remote vacancies (likely global remote / international contractor / EOR signals)
 * Tier 4: Vacancies with unknown eligibility (generic remote or unspecified boundaries)
 * Tier 5: Explicitly not eligible / geogated (US-only, security clearance, etc. - hard veto)
 */
export type PakistanPriorityTier = 1 | 2 | 3 | 4 | 5;

const PAKISTAN_EXPLICIT_REGEX =
  /\b(pakistan|lahore|karachi|islamabad|rawalpindi|faisalabad|peshawar|multan|quetta|sialkot|gujranwala|sukkur|abbottabad|bahawalpur|sargodha|mardan|kasur|sahiwal|gujrat)\b/i;
const PAKISTAN_PROVINCE_REGEX =
  /\b(sindh|kpk|khyber\s+pakhtunkhwa|balochistan|baluchistan|gilgit\s*[- ]?baltistan|azad\s+kashmir|ajk)\b/i;
const PK_CODE_REGEX = /(?:^|[,\s\/-])pk(?:[,\s\/-]|$)/i;
const FOREIGN_COUNTRY_REGEX =
  /\b(india|usa|united states|uk|united kingdom|germany|canada|australia|france|netherlands|spain|brazil|telangana|karnataka|maharashtra|bangalore|bengaluru|delhi|mumbai|chennai|pune|gurgaon|noida)\b/i;

/**
 * Evaluates whether a location string reliably indicates physical presence in Pakistan.
 * - Rejects matches when a foreign country or foreign hub is specified (e.g., "Hyderabad, India").
 * - Does NOT classify plain "Hyderabad" as Pakistan because it is an ambiguous global tech hub.
 * - Safely recognizes "Hyderabad, Pakistan", "Hyderabad, Sindh", and "Hyderabad, PK".
 * - Supports Pakistani provinces (Sindh, KPK, Balochistan, Gilgit-Baltistan, AJK).
 */
export function isPakistanLocation(location?: string | null): boolean {
  if (!location) return false;
  const loc = location.trim();
  if (loc.length === 0) return false;

  // Disqualify if foreign country, territory, or foreign tech hub is detected
  if (FOREIGN_COUNTRY_REGEX.test(loc)) return false;

  // Plain "Hyderabad" without explicit Pakistani qualification is ambiguous (major tech hub in India).
  // It must only match if explicitly qualified with Pakistan, Sindh, or PK.
  if (/\bhyderabad\b/i.test(loc)) {
    return /\b(pakistan|pk|sindh)\b/i.test(loc);
  }

  // Explicit country name
  if (/\bpakistan\b/i.test(loc)) return true;

  // Check major Pakistani cities, provinces, or 2-letter country code PK
  return (
    PAKISTAN_EXPLICIT_REGEX.test(loc) ||
    PK_CODE_REGEX.test(loc) ||
    PAKISTAN_PROVINCE_REGEX.test(loc)
  );
}

/**
 * Determines the Pakistan-first priority tier for a given job.
 * Grounded strictly in existing verified data without inventing geographic facts.
 *
 * Tier 1: Physically located in Pakistan (highest priority)
 * Tier 2: Remote jobs explicitly confirmed open to Pakistan
 * Tier 3: Other potentially eligible remote jobs (likely international contractor/EOR)
 * Tier 4: Unknown eligibility (generic remote or unspecified boundaries)
 * Tier 5: Explicitly not eligible (hard veto)
 */
export function determinePakistanPriorityTier(job: {
  location?: string | null;
  isRemote?: boolean;
  eligibilityStatus?: JobForFitEvaluation['eligibilityStatus'];
}): PakistanPriorityTier {
  // Tier 5: Ineligible (Hard exclusion / geogated)
  if (job.eligibilityStatus === 'not_eligible') {
    return 5;
  }

  // Tier 1: Physically located in Pakistan
  if (isPakistanLocation(job.location)) {
    return 1;
  }

  // Tier 2: Remote jobs explicitly open to applicants in Pakistan (confirmed)
  if (job.isRemote && job.eligibilityStatus === 'confirmed') {
    return 2;
  }

  // Tier 3: Other potentially eligible remote jobs (likely)
  if (job.isRemote && job.eligibilityStatus === 'likely') {
    return 3;
  }

  // Tier 4: Unknown eligibility or unspecified boundaries
  return 4;
}
