import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  isPakistanLocation,
  determinePakistanPriorityTier,
} from '../src/lib/matching/pakistan.ts';
import { evaluatePakistanEligibility } from '../src/lib/normalization/eligibility.ts';
import { calculateJobFitScore } from '../src/lib/matching/engine.ts';
import {
  rankJobsByFit,
  compareJobsForBestMatch,
  evaluateJobCandidateFit,
} from '../src/lib/matching/service.ts';
import type { CandidateProfileData } from '../src/lib/profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';

const testProfile: CandidateProfileData = {
  ...DEFAULT_CANDIDATE_PROFILE,
  skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'],
  preferredRoles: ['Full Stack Engineer'],
  remotePreference: 'remote_only',
  experienceYears: 4,
};

test('Pakistan Priority: isPakistanLocation accurately detects domestic locations and rejects false positives', () => {
  // Positive Pakistani locations
  assert.equal(isPakistanLocation('Lahore, Pakistan'), true);
  assert.equal(isPakistanLocation('Karachi, PK'), true);
  assert.equal(isPakistanLocation('Islamabad'), true);
  assert.equal(isPakistanLocation('Rawalpindi, Pakistan'), true);
  assert.equal(isPakistanLocation('Peshawar'), true);
  assert.equal(isPakistanLocation('Faisalabad'), true);
  assert.equal(isPakistanLocation('Remote, PK'), true);

  // Negative / Foreign / Generic locations
  assert.equal(isPakistanLocation('Hyderabad, India'), false, 'Hyderabad, India must NOT match Pakistan');
  assert.equal(isPakistanLocation('Berlin, Germany'), false);
  assert.equal(isPakistanLocation('San Francisco, CA, USA'), false);
  assert.equal(isPakistanLocation('London, UK'), false);
  assert.equal(isPakistanLocation('Toronto, Canada'), false);
  assert.equal(isPakistanLocation('Worldwide'), false);
  assert.equal(isPakistanLocation('Remote'), false);
  assert.equal(isPakistanLocation(null), false);
  assert.equal(isPakistanLocation(''), false);
});

test('Pakistan Priority: determinePakistanPriorityTier partitions jobs into the exact 5 specified tiers', () => {
  // Tier 1: Physically in Pakistan
  const tier1 = determinePakistanPriorityTier({
    location: 'Lahore, Pakistan',
    isRemote: true,
    eligibilityStatus: 'confirmed',
  });
  assert.equal(tier1, 1, 'Domestic Pakistani vacancy must receive Tier 1');

  // Tier 2: Remote explicitly open to Pakistan (confirmed)
  const tier2 = determinePakistanPriorityTier({
    location: 'Worldwide Remote',
    isRemote: true,
    eligibilityStatus: 'confirmed',
  });
  assert.equal(tier2, 2, 'Remote vacancy confirmed open to Pakistan must receive Tier 2');

  // Tier 3: Likely remote (international contractor / EOR signals)
  const tier3 = determinePakistanPriorityTier({
    location: 'Worldwide',
    isRemote: true,
    eligibilityStatus: 'likely',
  });
  assert.equal(tier3, 3, 'Global remote likely contractor vacancy must receive Tier 3');

  // Tier 4: Unknown eligibility (generic remote or unspecified boundaries)
  const tier4 = determinePakistanPriorityTier({
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'unknown',
  });
  assert.equal(tier4, 4, 'Generic remote with unknown eligibility must receive Tier 4');

  // Tier 5: Explicitly not eligible (hard veto)
  const tier5 = determinePakistanPriorityTier({
    location: 'Lahore, Pakistan', // Even if location string mentions Pakistan, hard exclusion makes it Tier 5
    isRemote: true,
    eligibilityStatus: 'not_eligible',
  });
  assert.equal(tier5, 5, 'Hard geogated / ineligible listing must strictly receive Tier 5');
});

test('Pakistan Ranking: Pakistan-located jobs rank above otherwise comparable international jobs', () => {
  // Job 1: Tier 1 - Physically in Lahore, Pakistan (fit ~85%)
  const jobDomestic = {
    id: 101,
    title: 'Full Stack Engineer',
    company: 'PakTech Solutions',
    location: 'Lahore, Pakistan',
    isRemote: true,
    description: 'React, TypeScript, Node.js role in Lahore.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Job 2: Tier 2 - Remote, explicitly confirmed open to Pakistan (fit ~85%)
  const jobRemoteConfirmed = {
    id: 102,
    title: 'Full Stack Engineer',
    company: 'Global EOR Inc',
    location: 'Worldwide Remote',
    isRemote: true,
    description: 'React, TypeScript, Node.js. Explicitly open to Pakistan via Deel.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Job 3: Tier 3 - Remote likely international contractor (fit ~85%)
  const jobRemoteLikely = {
    id: 103,
    title: 'Full Stack Engineer',
    company: 'Contractor Co',
    location: 'Worldwide',
    isRemote: true,
    description: 'React, TypeScript, Node.js contractor role.',
    eligibilityStatus: 'likely' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Job 4: Tier 4 - Generic remote with unknown boundaries (fit ~85%)
  const jobUnknown = {
    id: 104,
    title: 'Full Stack Engineer',
    company: 'Mystery Corp',
    location: 'Remote',
    isRemote: true,
    description: 'React, TypeScript, Node.js developer.',
    eligibilityStatus: 'unknown' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Job 5: Tier 5 - Geogated / Ineligible (hard veto)
  const jobIneligible = {
    id: 105,
    title: 'Full Stack Engineer',
    company: 'US Only Defense',
    location: 'US Remote',
    isRemote: true,
    description: 'React, TypeScript, Node.js. US Citizens only.',
    eligibilityStatus: 'not_eligible' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Rank in reverse order
  const result = rankJobsByFit(
    [jobIneligible, jobUnknown, jobRemoteLikely, jobRemoteConfirmed, jobDomestic],
    testProfile,
    { sort: 'best_match' }
  );

  assert.equal(result.rankedJobs.length, 5);
  assert.equal(result.rankedJobs[0].job.id, 101, '#1 must be Domestic Pakistan (Tier 1)');
  assert.equal(result.rankedJobs[1].job.id, 102, '#2 must be Remote Confirmed Pakistan (Tier 2)');
  assert.equal(result.rankedJobs[2].job.id, 103, '#3 must be Remote Likely (Tier 3)');
  assert.equal(result.rankedJobs[3].job.id, 104, '#4 must be Unknown Eligibility (Tier 4)');
  assert.equal(result.rankedJobs[4].job.id, 105, '#5 must be Ineligible / Vetoed (Tier 5)');
});

test('Pakistan Ranking: Domestic Pakistan job outranks higher-skill foreign unverified job', () => {
  // Domestic Pakistan role with moderate skill fit (e.g. 2/4 skills)
  const domesticModerateFit = {
    id: 201,
    title: 'Software Engineer',
    company: 'Karachi Devs',
    location: 'Karachi, Pakistan',
    isRemote: true,
    description: 'React and TypeScript developer in Karachi.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Foreign generic remote role with high skill fit (e.g. 4/4 skills) but unknown eligibility
  const foreignUnknownHighSkill = {
    id: 202,
    title: 'Full Stack Engineer',
    company: 'Unknown Co',
    location: 'Remote',
    isRemote: true,
    description: 'React, TypeScript, Node.js, and PostgreSQL required.',
    eligibilityStatus: 'unknown' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  const evalDomestic = evaluateJobCandidateFit(domesticModerateFit, testProfile);
  const evalForeign = evaluateJobCandidateFit(foreignUnknownHighSkill, testProfile);

  assert.equal(evalDomestic.fitEvaluation.pakistanTier, 1);
  assert.equal(evalForeign.fitEvaluation.pakistanTier, 4);

  // Under Best Match ranking, Domestic Pakistan (Tier 1) MUST rank before Foreign Unknown (Tier 4)
  const ranking = rankJobsByFit([foreignUnknownHighSkill, domesticModerateFit], testProfile, {
    sort: 'best_match',
  });

  assert.equal(ranking.rankedJobs[0].job.id, 201, 'Domestic Pakistani job must outrank foreign unverified job');
  assert.equal(ranking.rankedJobs[1].job.id, 202);
});

test('Pakistan Ranking: Preserves skills, title, and freshness ordering within the same tier', () => {
  // Two jobs both in Tier 1 (Lahore and Karachi)
  // Job A has 4/4 skills (fit ~95%)
  const jobHighFitTier1 = {
    id: 301,
    title: 'Full Stack Engineer',
    company: 'Apex PK',
    location: 'Lahore, Pakistan',
    isRemote: true,
    description: 'React, TypeScript, Node.js, PostgreSQL.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Job B has 2/4 skills (fit ~70%)
  const jobLowerFitTier1 = {
    id: 302,
    title: 'Software Developer',
    company: 'Beta PK',
    location: 'Karachi, Pakistan',
    isRemote: true,
    description: 'React and TypeScript.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  const result = rankJobsByFit([jobLowerFitTier1, jobHighFitTier1], testProfile, { sort: 'best_match' });

  assert.equal(result.rankedJobs[0].job.id, 301, 'Within Tier 1, higher fit score must win');
  assert.equal(result.rankedJobs[1].job.id, 302);
  assert.ok(
    result.rankedJobs[0].fitEvaluation.overallScore > result.rankedJobs[1].fitEvaluation.overallScore,
    'Fit score ordering must be strictly preserved within tier'
  );
});

test('Pakistan Ranking: Unknown eligibility jobs remain unknown and are not falsely verified', () => {
  const genericJob = {
    id: 401,
    title: 'Backend Engineer',
    company: 'Anywhere Tech',
    location: 'Remote',
    isRemote: true,
    description: 'Node.js and PostgreSQL backend work.',
    eligibilityStatus: 'unknown' as const,
  };

  const evaluated = evaluateJobCandidateFit(genericJob, testProfile);

  assert.equal(evaluated.fitEvaluation.pakistanTier, 4);
  assert.equal(evaluated.fitEvaluation.eligibilityScore, 50);
  assert.ok(
    evaluated.fitEvaluation.reasons.some((r) => r.type === 'unknown' && r.message.includes('Tier 4')),
    'Must explain Tier 4 unverified policy without false verification'
  );
});

test('Pakistan Ranking: Ineligible hard veto remains strictly intact with score <= 12', () => {
  const vetoedJob = {
    id: 501,
    title: 'Full Stack Engineer (US Only)',
    company: 'US Defense Tech',
    location: 'Lahore, PK', // Even with trick location string, not_eligible triggers veto!
    isRemote: true,
    description: 'US citizenship required. React, Node.js.',
    eligibilityStatus: 'not_eligible' as const,
  };

  const evaluated = evaluateJobCandidateFit(vetoedJob, testProfile);

  assert.equal(evaluated.fitEvaluation.pakistanTier, 5);
  assert.ok(evaluated.fitEvaluation.overallScore <= 12, 'Score must be capped at <= 12');
  assert.equal(evaluated.fitEvaluation.eligibilityScore, 0);
  assert.ok(evaluated.fitEvaluation.warnings.some((w) => w.includes('DISQUALIFIED')));
});

test('Location Edge Cases: Hyderabad is recognized ONLY with Pakistani qualification and rejected otherwise', () => {
  // Positive cases: explicitly qualified with Pakistan, Sindh, or PK
  assert.equal(isPakistanLocation('Hyderabad, Pakistan'), true, 'Hyderabad, Pakistan must match');
  assert.equal(isPakistanLocation('Hyderabad, Sindh'), true, 'Hyderabad, Sindh must match');
  assert.equal(isPakistanLocation('Hyderabad, PK'), true, 'Hyderabad, PK must match');
  assert.equal(isPakistanLocation('Hyderabad, Sindh, Pakistan'), true, 'Hyderabad, Sindh, Pakistan must match');

  // Negative cases: ambiguous or foreign tech hub
  assert.equal(isPakistanLocation('Hyderabad'), false, 'Plain Hyderabad must NOT match without qualification');
  assert.equal(isPakistanLocation('Hyderabad, India'), false, 'Hyderabad, India must NOT match');
  assert.equal(isPakistanLocation('Hyderabad, Telangana'), false, 'Hyderabad, Telangana must NOT match');
  assert.equal(isPakistanLocation('Hyderabad, Telangana, India'), false, 'Hyderabad, Telangana, India must NOT match');

  // Province-qualified locations
  assert.equal(isPakistanLocation('Sukkur, Sindh'), true, 'Sukkur, Sindh must match');
  assert.equal(isPakistanLocation('Peshawar, KPK'), true, 'Peshawar, KPK must match');
  assert.equal(isPakistanLocation('Quetta, Balochistan'), true, 'Quetta, Balochistan must match');
});

test('Eligibility Reclassification: Generic APAC/EMEA and multi-country EOR claims evaluate to likely, not confirmed', () => {
  // Broad APAC / EMEA phrasing
  const emeaJob = evaluatePakistanEligibility({
    title: 'Senior Frontend Engineer',
    location: 'Remote - EMEA / APAC',
    description: 'We are hiring across EMEA / APAC regions. Async communication.',
  });
  assert.equal(emeaJob.status, 'likely', 'Broad EMEA/APAC must evaluate to likely, NOT confirmed');
  assert.equal(emeaJob.confidence, 70);

  // Multi-country EOR marketing pitch without country list
  const eorJob = evaluatePakistanEligibility({
    title: 'Senior Backend Engineer',
    location: 'Worldwide Remote',
    description: 'We hire globally in 100+ countries through Deel and Remote.com.',
  });
  assert.equal(eorJob.status, 'likely', 'Generic 100+ countries EOR must evaluate to likely, NOT confirmed');
  assert.equal(eorJob.confidence, 70);

  // Explicit Pakistan mention MUST evaluate to confirmed
  const pakJob = evaluatePakistanEligibility({
    title: 'Full Stack Engineer',
    location: 'Remote',
    description: 'Hiring software engineers residing in Pakistan. Full benefits.',
  });
  assert.equal(pakJob.status, 'confirmed', 'Explicit Pakistan mention must evaluate to confirmed');
  assert.equal(pakJob.confidence, 90);
});

test('Badge & Tier Accuracy: On-site foreign jobs NEVER receive Tier 2 or Open to Pakistan status', () => {
  // On-site foreign job in Germany whose description happens to mention confirmed text
  const onSiteForeign = {
    location: 'Berlin, Germany',
    isRemote: false, // NOT remote!
    eligibilityStatus: 'confirmed' as const,
  };

  const tier = determinePakistanPriorityTier(onSiteForeign);
  assert.equal(tier, 4, 'On-site foreign job must evaluate to Tier 4, NEVER Tier 2');
});

test('Pakistan Ranking: Equal fit scores across different priority tiers are ordered strictly by Tier', () => {
  // Two jobs both having the exact same overall fit score (~85%), but differing tiers
  const tier2Job = {
    id: 601,
    title: 'Full Stack Engineer',
    company: 'Tier 2 Co',
    location: 'Worldwide Remote',
    isRemote: true,
    description: 'React, TypeScript, Node.js. Explicitly open to Pakistan.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  const tier3Job = {
    id: 602,
    title: 'Full Stack Engineer',
    company: 'Tier 3 Co',
    location: 'Worldwide Remote',
    isRemote: true,
    description: 'React, TypeScript, Node.js. International contractors via B2B.',
    eligibilityStatus: 'likely' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  const eval2 = evaluateJobCandidateFit(tier2Job, testProfile);
  const eval3 = evaluateJobCandidateFit(tier3Job, testProfile);

  assert.equal(eval2.fitEvaluation.pakistanTier, 2);
  assert.equal(eval3.fitEvaluation.pakistanTier, 3);

  // Compare directly using compareJobsForBestMatch
  const comparison = compareJobsForBestMatch(eval2, eval3);
  assert.ok(comparison < 0, 'Tier 2 must sort before Tier 3 even when scores and dates are identical');

  // Verify comparator handles absent pakistanTier via on-the-fly fallback
  const evalWithoutTier = {
    ...eval2,
    fitEvaluation: {
      ...eval2.fitEvaluation,
      pakistanTier: undefined,
    },
  };
  const fallbackComparison = compareJobsForBestMatch(evalWithoutTier, eval3);
  assert.ok(fallbackComparison < 0, 'Comparator must compute fallback tier dynamically when pakistanTier is undefined');
});

test('Candidate Pool Regression: Relevant software engineering jobs with unknown eligibility are not crowded out', () => {
  // Candidate profile prefers Full Stack Engineer
  // Job 1: Relevant software developer with unknown eligibility
  const relevantUnknownJob = {
    id: 701,
    title: 'Full Stack Engineer',
    company: 'Tech Corp',
    location: 'Remote',
    isRemote: true,
    eligibilityStatus: 'unknown' as const,
    description: 'React, TypeScript, Node.js, PostgreSQL.',
  };

  // Job 2: Irrelevant sales role with likely eligibility
  const irrelevantLikelyJob = {
    id: 702,
    title: 'Enterprise Account Executive',
    company: 'Sales Corp',
    location: 'Worldwide Remote',
    isRemote: true,
    eligibilityStatus: 'likely' as const,
    description: 'B2B sales and quotas.',
  };

  const evalRelevant = evaluateJobCandidateFit(relevantUnknownJob, testProfile);
  const evalIrrelevant = evaluateJobCandidateFit(irrelevantLikelyJob, testProfile);

  // The relevant software job has much higher overall fit score
  assert.ok(
    evalRelevant.fitEvaluation.overallScore > evalIrrelevant.fitEvaluation.overallScore,
    `Relevant software job (${evalRelevant.fitEvaluation.overallScore}%) must have higher fit than sales job (${evalIrrelevant.fitEvaluation.overallScore}%)`
  );

  // In matching/ranking, relevant job with higher fit score is properly evaluated
  const ranked = rankJobsByFit([irrelevantLikelyJob, relevantUnknownJob], testProfile, {
    sort: 'best_match',
  });
  // Although Tier 3 precedes Tier 4, candidate pool pre-filtering now keeps both in the pool
  assert.equal(ranked.rankedJobs.length, 2);
});
