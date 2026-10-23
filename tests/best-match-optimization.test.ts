import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateJobFitScore } from '../src/lib/matching/engine.ts';
import { rankJobsByFit, evaluateJobCandidateFit } from '../src/lib/matching/service.ts';
import { getDashboardJobs } from '../src/lib/db/jobs-query.ts';
import type { CandidateProfileData } from '../src/lib/profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';

test('Optimization: Lean candidate projection contains all required fields for calculateJobFitScore', () => {
  const profile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'],
    preferredRoles: ['Full Stack Engineer'],
    remotePreference: 'remote_only',
    experienceYears: 4,
  };

  // Simulates the exact 10-field lean object retrieved from Stage 1
  const leanJob = {
    id: 101,
    title: 'Full Stack Engineer',
    company: 'Apex Labs',
    location: 'Remote',
    isRemote: true,
    jobType: 'Full-time',
    publishedAt: new Date('2026-10-20T10:00:00Z'),
    discoveredAt: new Date('2026-10-20T11:00:00Z'),
    eligibilityStatus: 'confirmed' as const,
    description: 'We are seeking a Full Stack Engineer with expertise in React, TypeScript, Node.js, and PostgreSQL.',
  };

  const evaluation = calculateJobFitScore(leanJob, profile);

  // Assert all fit score components compute cleanly
  assert.equal(typeof evaluation.overallScore, 'number');
  assert.ok(evaluation.overallScore >= 80, `Expected strong match >= 80, got ${evaluation.overallScore}`);
  assert.equal(evaluation.grade, 'strong_match');
  assert.equal(evaluation.skillScore, 100);
  assert.equal(evaluation.roleScore, 85);
  assert.equal(evaluation.remoteScore, 100);
  assert.equal(evaluation.eligibilityScore, 100);

  // Verify matched, partial, and missing skill explanations
  assert.equal(evaluation.matchedSkills.length, 4);
  assert.ok(evaluation.matchedSkills.includes('React'));
  assert.ok(evaluation.matchedSkills.includes('TypeScript'));
  assert.ok(evaluation.matchedSkills.includes('Node.js'));
  assert.ok(evaluation.matchedSkills.includes('PostgreSQL'));
  assert.equal(evaluation.missingSkills.length, 0);
  assert.equal(evaluation.partialSkills.length, 0);
});

test('Optimization: High-fit job outside the newest 200 jobs successfully ranks at #1 across full catalog', () => {
  const profile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Next.js'],
    preferredRoles: ['Frontend Engineer'],
    remotePreference: 'remote_only',
  };

  // Generate 250 jobs: indices 0-248 are recent moderate/low fit jobs; index 249 is an older 90%+ match
  const catalog = [];
  for (let i = 0; i < 249; i++) {
    catalog.push({
      id: i + 1,
      title: `General Developer ${i + 1}`,
      company: `Corp ${i + 1}`,
      location: 'Various',
      isRemote: false,
      jobType: 'Full-time',
      publishedAt: new Date(2026, 9, 20, 10, i),
      discoveredAt: new Date(2026, 9, 20, 10, i),
      eligibilityStatus: 'unknown' as const,
      description: 'C++, Java, Spring vacancy.',
    });
  }

  // Job 250: Published days earlier, would be completely hidden under a 200-item limit
  const highFitOlderJob = {
    id: 999,
    title: 'Frontend Engineer',
    company: 'NextGen AI',
    location: 'Worldwide',
    isRemote: true,
    jobType: 'Full-time',
    publishedAt: new Date(2026, 9, 10, 8, 0), // Older publication date
    discoveredAt: new Date(2026, 9, 10, 8, 0),
    eligibilityStatus: 'confirmed' as const,
    description: 'We require React, TypeScript, and Next.js.',
  };
  catalog.push(highFitOlderJob);

  // When catalog is ranked using full-coverage candidate pool (up to 1,000)
  const result = rankJobsByFit(catalog, profile, { sort: 'best_match', page: 1, pageSize: 20 });

  assert.equal(result.totalCount, 250);
  assert.equal(result.rankedJobs.length, 20);
  assert.equal(result.rankedJobs[0].job.id, 999, 'Job #999 must rank at #1 despite being outside the first 200 chronological jobs');
  assert.ok(result.rankedJobs[0].fitEvaluation.overallScore >= 85);
});

test('Optimization: Deterministic tie-breaking across equal fit scores respects freshness then ID', () => {
  const profile = DEFAULT_CANDIDATE_PROFILE;

  const jobA = {
    id: 10,
    title: 'Developer',
    company: 'Alpha',
    location: 'Remote',
    isRemote: true,
    publishedAt: new Date('2026-10-21T12:00:00Z'),
    discoveredAt: new Date('2026-10-21T12:00:00Z'),
    eligibilityStatus: 'confirmed' as const,
    description: 'React developer',
  };

  const jobB = {
    id: 20,
    title: 'Developer',
    company: 'Beta',
    location: 'Remote',
    isRemote: true,
    publishedAt: new Date('2026-10-20T12:00:00Z'), // 1 day older
    discoveredAt: new Date('2026-10-20T12:00:00Z'),
    eligibilityStatus: 'confirmed' as const,
    description: 'React developer',
  };

  // Freshness tie-breaker: Job A is newer
  const resFreshness = rankJobsByFit([jobB, jobA], profile, { sort: 'best_match' });
  assert.equal(resFreshness.rankedJobs[0].job.id, 10, 'Newer job must win secondary tie-breaker');

  // Exact date tie-breaker: Higher ID wins
  const jobEqualDateLowId = { ...jobA, id: 5 };
  const jobEqualDateHighId = { ...jobA, id: 95 };
  const resId = rankJobsByFit([jobEqualDateLowId, jobEqualDateHighId], profile, { sort: 'best_match' });
  assert.equal(resId.rankedJobs[0].job.id, 95, 'Higher job ID must deterministically win exact ties');
  assert.equal(resId.rankedJobs[1].job.id, 5);
});

test('Optimization: Minimum-fit threshold filtering (70%+, 80%+, 90%) correctly bounds candidate pool', () => {
  const profile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js'],
    preferredRoles: ['React Developer'],
    remotePreference: 'remote_only',
  };

  const highMatch = {
    id: 1,
    title: 'React Developer',
    company: 'Apex',
    isRemote: true,
    eligibilityStatus: 'confirmed' as const,
    description: 'React, TypeScript, and Node.js.',
    publishedAt: new Date('2026-10-22T00:00:00Z'),
  };

  const moderateMatch = {
    id: 2,
    title: 'Web Engineer',
    company: 'Medium',
    isRemote: true,
    eligibilityStatus: 'unknown' as const,
    description: 'React and Python vacancy.',
    publishedAt: new Date('2026-10-22T01:00:00Z'),
  };

  const lowMatch = {
    id: 3,
    title: 'Data Analyst',
    company: 'Low',
    isRemote: false,
    eligibilityStatus: 'unknown' as const,
    description: 'Excel and Tableau.',
    publishedAt: new Date('2026-10-22T02:00:00Z'),
  };

  const pool = [highMatch, moderateMatch, lowMatch];

  // 1. All matches
  const resAll = rankJobsByFit(pool, profile, { sort: 'best_match' });
  assert.equal(resAll.totalCount, 3);

  // 2. 70%+ filter
  const res70 = rankJobsByFit(pool, profile, { sort: 'best_match', minFit: 70 });
  assert.ok(res70.rankedJobs.every((r) => r.fitEvaluation.overallScore >= 70));
  assert.ok(!res70.rankedJobs.some((r) => r.job.id === 3), 'Low match must be excluded');

  // 3. 90%+ filter
  const res90 = rankJobsByFit(pool, profile, { sort: 'best_match', minFit: 90 });
  assert.equal(res90.rankedJobs.length, 1);
  assert.equal(res90.rankedJobs[0].job.id, 1);
  assert.ok(res90.rankedJobs[0].fitEvaluation.overallScore >= 90);

  // 4. Threshold higher than all returns empty totalCount and 0 items safely
  const res99 = rankJobsByFit(pool, profile, { sort: 'best_match', minFit: 99 });
  assert.equal(res99.totalCount, 0);
  assert.equal(res99.rankedJobs.length, 0);
});

test('Optimization: Hard veto strictly enforced on not_eligible status', () => {
  const profile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript'],
    preferredRoles: ['React Developer'],
  };

  const disqualifiedJob = {
    id: 777,
    title: 'React Developer (US Citizen Only)',
    company: 'GovCorp',
    isRemote: true,
    eligibilityStatus: 'not_eligible' as const,
    description: 'React and TypeScript needed. US security clearance required.',
  };

  const evalResult = evaluateJobCandidateFit(disqualifiedJob, profile);
  assert.ok(evalResult.fitEvaluation.overallScore <= 12, 'Hard veto must cap score at <= 12');
  assert.equal(evalResult.fitEvaluation.eligibilityScore, 0);
  assert.ok(evalResult.fitEvaluation.warnings.some((w) => w.includes('DISQUALIFIED')));
});

test('Optimization: Graceful error fallback when database is unconfigured', async () => {
  const originalUrl = process.env.DATABASE_URL;
  try {
    delete process.env.DATABASE_URL;

    // Test Best Match fallback
    const resBestMatch = await getDashboardJobs({ sort: 'best_match', page: 1, pageSize: 20 });
    assert.equal(resBestMatch.jobs.length, 0);
    assert.equal(resBestMatch.totalCount, 0);
    assert.ok(resBestMatch.error, 'Must return graceful error message');

    // Test minFit fallback
    const resMinFit = await getDashboardJobs({ minFit: 70, page: 1, pageSize: 20 });
    assert.equal(resMinFit.jobs.length, 0);
    assert.equal(resMinFit.totalCount, 0);
    assert.ok(resMinFit.error);
  } finally {
    process.env.DATABASE_URL = originalUrl;
  }
});
