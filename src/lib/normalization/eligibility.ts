export type EligibilityStatus = 'confirmed' | 'likely' | 'unknown' | 'not_eligible';

export interface EligibilityEvidence {
  matchedExclusions: string[];
  matchedInclusions: string[];
  matchedContractorSignals: string[];
  locationSnippet: string;
  contradictionsFound: string[];
}

export interface EligibilityEvaluation {
  status: EligibilityStatus;
  confidence: number; // 0 to 100 explainable score
  reasons: string[];
  evidence: EligibilityEvidence;
}

export interface JobEligibilityInput {
  title: string;
  location?: string | null;
  description?: string | null;
  rawTags?: string[] | null;
}

/**
 * Hard exclusion regexes indicating geographic, citizenship, or legal barriers
 * that disqualify applicants residing in Pakistan.
 */
const EXCLUSION_RULES: { id: string; regex: RegExp; explanation: string }[] = [
  {
    id: 'us_citizens_or_residents_only',
    regex: /\b(us|u\.s\.|united states)\s+(only|citizens|residents|based|nationals)\b/i,
    explanation: 'Restricted exclusively to US citizens, residents, or US-based personnel.',
  },
  {
    id: 'us_residence_required',
    regex: /\b(must\s+reside\s+in\s+(the\s+)?(us|united states|north america|50 states))\b/i,
    explanation: 'Mandates permanent residency inside the United States or North America.',
  },
  {
    id: 'us_work_authorization_no_sponsorship',
    regex: /\b(work\s+authorization\s+in\s+(the\s+)?(us|united states)\s+(is\s+)?required|without\s+(visa\s+)?sponsorship|no\s+sponsorship\s+available|sponsorship\s+is\s+not\s+available)\b/i,
    explanation: 'Requires pre-existing US work authorization without employer sponsorship.',
  },
  {
    id: 'security_clearance_required',
    regex: /\b(security\s+clearance\s+(is\s+)?required|active\s+security\s+clearance|ts\/sci|secret\s+clearance)\b/i,
    explanation: 'Requires national government or military security clearance.',
  },
  {
    id: 'country_specific_exclusion',
    regex: /\b(canada|uk|united kingdom|germany|france|netherlands|australia|latam|latin america|europe)\s+(only|residents|citizens|based)\b/i,
    explanation: 'Restricted to specific regional or national boundaries outside Pakistan.',
  },
  {
    id: 'no_contractors_or_c2c',
    regex: /\b(no\s+(c2c|corp-to-corp|international\s+applicants|international\s+contractors))\b/i,
    explanation: 'Prohibits B2B / C2C or international contractor engagements.',
  },
  {
    id: 'strict_americas_timezone_no_exceptions',
    regex: /\b(pst|pdt|pacific time|est|eastern time)\s+only\s*(\(|\[)?\s*no\s+exceptions\s*(\)|\])?/i,
    explanation: 'Strict Americas timezone mandatory with explicit no-exception policy.',
  },
];

/**
 * Positive inclusion regexes explicitly confirming Pakistan or South Asia eligibility.
 */
const CONFIRMATION_RULES: { id: string; regex: RegExp; explanation: string }[] = [
  {
    id: 'explicit_pakistan_mention',
    regex: /\b(pakistan|pakistani|asia\/karachi)\b/i,
    explanation: 'Explicitly specifies Pakistan as an eligible hiring location or supported jurisdiction.',
  },
  {
    id: 'south_asia_regional_mention',
    regex: /\bsouth\s+asia\b/i,
    explanation: 'Explicitly encompasses South Asia regional hiring boundaries.',
  },
];

/**
 * Indicators of universal global remote hiring and contractor acceptance.
 */
const GLOBAL_LIKELY_RULES: { id: string; regex: RegExp; explanation: string }[] = [
  {
    id: 'work_from_anywhere_phrasing',
    regex: /\b(work\s+from\s+anywhere|anywhere\s+in\s+the\s+world|true\s+global\s+remote|worldwide\s+remote|100%\s+distributed\s+across\s+the\s+globe|international\s+remote)\b/i,
    explanation: 'Advertised as global/worldwide remote without geographic gating.',
  },
  {
    id: 'contractor_or_eor_support',
    regex: /\b(b2b\s+contract|independent\s+contractor|eor|deel|remote\.com|oyster)\b/i,
    explanation: 'Mentions international B2B contractor or Employer of Record hiring mechanisms.',
  },
  {
    id: 'universal_eor_global_hire',
    regex: /\b(hire\s+(globally|anywhere)\s+(in|across)\s+[0-9]+(\+)?\s*countries\s+(via|through)\s*(deel|remote\.com|oyster))\b/i,
    explanation: 'Mentions multi-country Employer of Record (EOR) hiring infrastructure.',
  },
  {
    id: 'broad_regional_apac_emea',
    regex: /\b(apac\s*\/\s*emea|emea\s*\/\s*apac)\b/i,
    explanation: 'Broad APAC / EMEA regional phrasing without country-specific confirmation.',
  },
  {
    id: 'async_or_timezone_flexibility',
    regex: /\b(async-first|asynchronous\s+communication|utc\s*[\+\-]\s*[0-4]|gmt\s*[\+\-]\s*[0-4])\b/i,
    explanation: 'Timezone flexible or async-first work environment compatible with PKT (UTC+5).',
  },
];

/**
 * Generic remote keywords that do NOT confirm international eligibility.
 */
const GENERIC_REMOTE_REGEX = /\b(remote|work\s+from\s+home|telecommute|virtual|distributed)\b/i;

/**
 * Pure, deterministic classifier for Pakistan job eligibility.
 *
 * Rules:
 * 1. Hard exclusions strictly veto eligibility, even if title/location says "Worldwide Remote".
 * 2. Contradictions between location and description are surfaced explicitly.
 * 3. Generic "Remote" alone yields `unknown` (never assumed to be worldwide or Pakistan-eligible).
 * 4. `confirmed` requires explicit country/jurisdiction verification or explicit worldwide EOR support.
 * 5. `likely` requires strong universal/contractor evidence with zero negative exclusions.
 */
export function evaluatePakistanEligibility(input: JobEligibilityInput): EligibilityEvaluation {
  const title = input.title ?? '';
  const location = input.location ?? '';
  const description = input.description ?? '';
  const tags = (input.rawTags ?? []).join(' ');

  const combinedSearchText = `${title} \n ${location} \n ${tags} \n ${description}`;
  const locationText = `${title} \n ${location} \n ${tags}`;

  const matchedExclusions: string[] = [];
  const matchedInclusions: string[] = [];
  const matchedContractorSignals: string[] = [];
  const contradictionsFound: string[] = [];
  const reasons: string[] = [];

  // Check Exclusions
  for (const rule of EXCLUSION_RULES) {
    if (rule.regex.test(combinedSearchText)) {
      matchedExclusions.push(rule.id);
      reasons.push(rule.explanation);
    }
  }

  // Check Inclusions
  for (const rule of CONFIRMATION_RULES) {
    if (rule.regex.test(combinedSearchText)) {
      matchedInclusions.push(rule.id);
    }
  }

  // Check Global / Contractor Signals
  for (const rule of GLOBAL_LIKELY_RULES) {
    if (rule.regex.test(combinedSearchText)) {
      matchedContractorSignals.push(rule.id);
    }
  }

  // Check for Contradictions: e.g. Location says "Worldwide" but description says "US Only"
  const locationHasWorldwide = /\b(worldwide|anywhere|global)\b/i.test(locationText);
  if (locationHasWorldwide && matchedExclusions.length > 0) {
    contradictionsFound.push(
      'Location label suggests "Worldwide/Global Remote", but job details mandate regional exclusions.'
    );
  }

  const evidence: EligibilityEvidence = {
    matchedExclusions,
    matchedInclusions,
    matchedContractorSignals,
    locationSnippet: location.trim(),
    contradictionsFound,
  };

  // 1. Hard Exclusion Veto -> not_eligible
  if (matchedExclusions.length > 0) {
    if (contradictionsFound.length > 0) {
      reasons.unshift(...contradictionsFound);
    }
    return {
      status: 'not_eligible',
      confidence: 95,
      reasons,
      evidence,
    };
  }

  // 2. Explicit Confirmation -> confirmed
  if (matchedInclusions.length > 0) {
    for (const rule of CONFIRMATION_RULES) {
      if (rule.regex.test(combinedSearchText)) {
        reasons.push(rule.explanation);
      }
    }
    return {
      status: 'confirmed',
      confidence: 90,
      reasons,
      evidence,
    };
  }

  // 3. Global Phrasing & Contractor Signals -> likely
  if (matchedContractorSignals.length > 0) {
    for (const rule of GLOBAL_LIKELY_RULES) {
      if (rule.regex.test(combinedSearchText)) {
        reasons.push(rule.explanation);
      }
    }
    reasons.push(
      'Likely eligible: universal global remote and contractor signals detected with no geographic exclusion. Verify exact payroll/entity options during review.'
    );
    return {
      status: 'likely',
      confidence: 70,
      reasons,
      evidence,
    };
  }

  // 4. Generic Remote or Missing Information -> unknown
  const hasGenericRemote = GENERIC_REMOTE_REGEX.test(combinedSearchText);
  if (hasGenericRemote) {
    reasons.push(
      'Posting uses a generic "remote" label without specifying geographic boundaries, eligible countries, or tax restrictions.'
    );
  } else {
    reasons.push('No location, remote policy, or geographic eligibility information was specified in the posting.');
  }

  return {
    status: 'unknown',
    confidence: 25,
    reasons,
    evidence,
  };
}
