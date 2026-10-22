import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  rankJobsByFit,
  evaluateJobCandidateFit,
  compareJobsForBestMatch,
} from '../src/lib/matching/service.ts';
import { calculateJobFitScore } from '../src/lib/matching/engine.ts';
import type { CandidateProfileData } from '../src/lib/profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';

test('Server Ranking: 95% job, 80% job, and 60% job appear in descending order under best_match', () => {
  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'],
    preferredRoles: ['Full Stack Engineer'],
    remotePreference: 'remote_only',
  };

  // Job A: Perfect match (matching skills, preferred role, 100% remote, confirmed eligibility)
  const jobA = {
    id: 1,
    title: 'Full Stack Engineer',
    company: 'Alpha Corp',
    isRemote: true,
    description: 'Looking for a Full Stack Engineer with React, TypeScript, Node.js, and PostgreSQL.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-15T10:00:00Z'),
  };

  // Job B: Moderate match (general developer title, 3/4 skills, unknown eligibility)
  const jobB = {
    id: 2,
    title: 'Software Developer',
    company: 'Beta Corp',
    isRemote: true,
    description: 'Looking for React, TypeScript, and Python.',
    eligibilityStatus: 'unknown' as const,
    publishedAt: new Date('2026-10-18T10:00:00Z'),
  };

  // Job C: Low match (mismatched role, 0 matching skills, on-site)
  const jobC = {
    id: 3,
    title: 'Data Analyst',
    company: 'Gamma Corp',
    isRemote: false,
    description: 'Must have Excel, Tableau, and R.',
    eligibilityStatus: 'unknown' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Input in reverse score order (C, B, A)
  const result = rankJobsByFit([jobC, jobB, jobA], candidate, { sort: 'best_match' });

  assert.equal(result.rankedJobs.length, 3);
  const scoreA = result.rankedJobs[0].fitEvaluation.overallScore;
  const scoreB = result.rankedJobs[1].fitEvaluation.overallScore;
  const scoreC = result.rankedJobs[2].fitEvaluation.overallScore;

  assert.equal(result.rankedJobs[0].job.id, 1, 'Top ranked job must be Job A');
  assert.equal(result.rankedJobs[1].job.id, 2, 'Second ranked job must be Job B');
  assert.equal(result.rankedJobs[2].job.id, 3, 'Third ranked job must be Job C');

  assert.ok(scoreA > scoreB, `Score A (${scoreA}) must be > Score B (${scoreB})`);
  assert.ok(scoreB > scoreC, `Score B (${scoreB}) must be > Score C (${scoreC})`);
});

test('Server Ranking: High-fit job originally on late page moves to page 1 under best_match', () => {
  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Next.js', 'Node.js', 'PostgreSQL'],
    preferredRoles: ['React Developer'],
    remotePreference: 'remote_only',
  };

  // Synthesize 25 jobs: jobs 1 to 24 are low-fit published recently, job 25 is high-fit published older
  const catalog = [];
  for (let i = 1; i <= 24; i++) {
    catalog.push({
      id: i,
      title: `Ruby Developer ${i}`,
      company: `OldCorp ${i}`,
      isRemote: false,
      description: 'Ruby, Rails, and PHP vacancy.',
      eligibilityStatus: 'unknown' as const,
      publishedAt: new Date(2026, 9, 20, 10, i), // Oct 2026 (newer)
      discoveredAt: new Date(2026, 9, 20, 10, i),
    });
  }

  // Job 25: Published 5 days earlier (would be on page 2 in default chronological order)
  const highFitJob = {
    id: 25,
    title: 'React Developer',
    company: 'DreamStack AI',
    isRemote: true,
    description: 'We require React, TypeScript, Next.js, Node.js, and PostgreSQL.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date(2026, 9, 15, 10, 0), // Older publication date
    discoveredAt: new Date(2026, 9, 15, 10, 0),
  };
  catalog.push(highFitJob);

  // Default ordering (chronological / unsorted): Job 25 is at index 24 (Page 2 when pageSize = 20)
  const defaultPage1 = rankJobsByFit(catalog, candidate, { page: 1, pageSize: 20 });
  assert.equal(defaultPage1.rankedJobs.length, 20);
  assert.ok(
    !defaultPage1.rankedJobs.some((r) => r.job.id === 25),
    'Job 25 should NOT be on Page 1 without best_match ranking'
  );

  // Best Match ordering: Job 25 moves to #1 position on Page 1
  const bestMatchPage1 = rankJobsByFit(catalog, candidate, {
    sort: 'best_match',
    page: 1,
    pageSize: 20,
  });

  assert.equal(bestMatchPage1.rankedJobs.length, 20);
  assert.equal(bestMatchPage1.totalCount, 25);
  assert.equal(bestMatchPage1.totalPages, 2);
  assert.equal(bestMatchPage1.rankedJobs[0].job.id, 25, 'High fit job 25 must appear at index 0 on Page 1');
  assert.ok(bestMatchPage1.rankedJobs[0].fitEvaluation.overallScore >= 80);
});

test('Server Ranking: Tie-breaking is strictly deterministic across equal fit scores', () => {
  const candidate = DEFAULT_CANDIDATE_PROFILE;

  // Job 1 and Job 2 have identical scores, but Job 2 is published more recently
  const jobNewer = {
    id: 10,
    title: 'Frontend Developer',
    company: 'Company A',
    isRemote: true,
    description: 'React, TypeScript, Next.js',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-21T12:00:00Z'),
  };

  const jobOlder = {
    id: 20,
    title: 'Frontend Developer',
    company: 'Company B',
    isRemote: true,
    description: 'React, TypeScript, Next.js',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T12:00:00Z'),
  };

  // Compare both input orders
  const res1 = rankJobsByFit([jobOlder, jobNewer], candidate, { sort: 'best_match' });
  const res2 = rankJobsByFit([jobNewer, jobOlder], candidate, { sort: 'best_match' });

  assert.equal(res1.rankedJobs[0].job.id, 10, 'Newer job must win secondary ordering');
  assert.equal(res2.rankedJobs[0].job.id, 10, 'Result must be independent of memory order');

  // Equal score AND equal publication date: higher Job ID breaks tie deterministically
  const jobSameDateLowId = {
    ...jobNewer,
    id: 5,
    publishedAt: new Date('2026-10-21T12:00:00Z'),
  };
  const jobSameDateHighId = {
    ...jobNewer,
    id: 95,
    publishedAt: new Date('2026-10-21T12:00:00Z'),
  };

  const resTie = rankJobsByFit([jobSameDateLowId, jobSameDateHighId], candidate, { sort: 'best_match' });
  assert.equal(resTie.rankedJobs[0].job.id, 95, 'Higher job ID must break exact ties');
  assert.equal(resTie.rankedJobs[1].job.id, 5);
});

test('Server Ranking: Preserves 40/25/15/20 weight formula and hard veto', () => {
  const profile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js'],
    preferredRoles: ['React Developer'],
    remotePreference: 'remote_only',
  };

  // Geogated job (not eligible) with matching stack
  const geogatedJob = {
    id: 99,
    title: 'Senior React Developer (US Citizens Only)',
    company: 'GovTech',
    isRemote: true,
    description: 'React, TypeScript, Node.js required. Security clearance needed.',
    eligibilityStatus: 'not_eligible' as const,
  };

  const evaluated = evaluateJobCandidateFit(geogatedJob, profile);
  assert.ok(
    evaluated.fitEvaluation.overallScore <= 12,
    `Hard veto must cap score at <= 12, got ${evaluated.fitEvaluation.overallScore}`
  );
  assert.equal(evaluated.fitEvaluation.eligibilityScore, 0);
  assert.ok(evaluated.fitEvaluation.warnings.some((w) => w.includes('DISQUALIFIED')));
});

test('Server Ranking: Candidate alias normalization works in server-side matching', () => {
  // Candidate entered non-standard aliases
  const aliasProfile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['Node', 'Postgres', 'Next', 'Tailwind CSS', 'HTML/CSS'],
    preferredRoles: ['Software Engineer'],
  };

  // Job specifies canonical naming
  const canonicalJob = {
    id: 100,
    title: 'Software Engineer',
    company: 'ModernStack Inc',
    isRemote: true,
    description: 'Requirements: Node.js, PostgreSQL, Next.js, Tailwind, HTML, and CSS.',
    eligibilityStatus: 'confirmed' as const,
  };

  const evaluated = evaluateJobCandidateFit(canonicalJob, aliasProfile);
  const matched = evaluated.fitEvaluation.matchedSkills;

  assert.ok(matched.includes('Node.js'), 'Node should match Node.js');
  assert.ok(matched.includes('PostgreSQL'), 'Postgres should match PostgreSQL');
  assert.ok(matched.includes('Next.js'), 'Next should match Next.js');
  assert.ok(matched.includes('Tailwind'), 'Tailwind CSS should match Tailwind');
  assert.ok(matched.includes('HTML'), 'HTML/CSS should match HTML');
  assert.ok(matched.includes('CSS'), 'HTML/CSS should match CSS');
  assert.equal(evaluated.fitEvaluation.missingSkills.length, 0);
  assert.equal(evaluated.fitEvaluation.skillScore, 100);
});

test('Server Ranking: Data contract guarantees bounded pagination without catalog leakage', () => {
  const candidate = DEFAULT_CANDIDATE_PROFILE;

  // Synthesize 100 jobs
  const largeCatalog = Array.from({ length: 100 }, (_, i) => ({
    id: i + 1,
    title: `Engineer ${i + 1}`,
    company: `Company ${i + 1}`,
    isRemote: true,
    description: 'Software development role',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date(2026, 9, 1, 0, i),
  }));

  const page1 = rankJobsByFit(largeCatalog, candidate, {
    sort: 'best_match',
    page: 1,
    pageSize: 20,
  });

  // Strict data contract assertions:
  assert.equal(page1.rankedJobs.length, 20, 'Browser must only receive exactly 20 jobs for Page 1');
  assert.equal(page1.totalCount, 100, 'Total count reflects whole filtered catalog');
  assert.equal(page1.totalPages, 5, 'Total pages reflects 100 / 20 = 5');
  assert.equal(page1.page, 1);
  assert.equal(page1.pageSize, 20);

  // Page 5
  const page5 = rankJobsByFit(largeCatalog, candidate, {
    sort: 'best_match',
    page: 5,
    pageSize: 20,
  });
  assert.equal(page5.rankedJobs.length, 20);
  assert.equal(page5.page, 5);

  // Page 6 (out of range)
  const page6 = rankJobsByFit(largeCatalog, candidate, {
    sort: 'best_match',
    page: 6,
    pageSize: 20,
  });
  assert.equal(page6.rankedJobs.length, 0, 'Out of bounds page returns 0 jobs without error');
});

test('Server Ranking: Filters jobs by minimum fit threshold (70%+, 80%+, 90%+) server-side', () => {
  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Next.js', 'Node.js', 'PostgreSQL'],
    preferredRoles: ['React Developer'],
    remotePreference: 'remote_only',
    experienceYears: 5,
  };

  // Job 1: 90%+ fit (all matching skills, preferred role, confirmed, 100% remote)
  const jobHigh = {
    id: 1,
    title: 'Senior React Developer',
    company: 'Apex AI',
    isRemote: true,
    description: 'We need React, TypeScript, Next.js, Node.js, and PostgreSQL.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T10:00:00Z'),
  };

  // Job 2: ~75% fit (partial role, 3/5 skills, confirmed, remote)
  const jobMedium = {
    id: 2,
    title: 'Full Stack Web Developer',
    company: 'Medium Co',
    isRemote: true,
    description: 'React, TypeScript, Python.',
    eligibilityStatus: 'confirmed' as const,
    publishedAt: new Date('2026-10-20T11:00:00Z'),
  };

  // Job 3: ~50% fit (unrelated title, 1 skill, unknown eligibility)
  const jobLow = {
    id: 3,
    title: 'Data Analyst',
    company: 'Low Corp',
    isRemote: false,
    description: 'Excel, SQL, and React.',
    eligibilityStatus: 'unknown' as const,
    publishedAt: new Date('2026-10-20T12:00:00Z'),
  };

  const catalog = [jobHigh, jobMedium, jobLow];

  // 1. All Matches (no minFit filter)
  const resAll = rankJobsByFit(catalog, candidate, { sort: 'best_match' });
  assert.equal(resAll.rankedJobs.length, 3);
  assert.equal(resAll.totalCount, 3);

  // 2. 70%+ Filter: jobHigh (96%) and jobMedium (85%) qualify, jobLow (~48%) excluded
  const res70 = rankJobsByFit(catalog, candidate, { sort: 'best_match', minFit: 70 });
  assert.equal(res70.rankedJobs.length, 2);
  assert.ok(res70.rankedJobs.every((j) => j.fitEvaluation.overallScore >= 70));
  assert.ok(!res70.rankedJobs.some((j) => j.job.id === 3), 'Job 3 (low fit) must be excluded under 70%+ filter');

  // 3. 80%+ Filter: jobHigh (96%) and jobMedium (85%) qualify
  const res80 = rankJobsByFit(catalog, candidate, { sort: 'best_match', minFit: 80 });
  assert.equal(res80.rankedJobs.length, 2);
  assert.ok(res80.rankedJobs.every((j) => j.fitEvaluation.overallScore >= 80));

  // 4. 90%+ Filter: only jobHigh (96%) qualifies
  const res90 = rankJobsByFit(catalog, candidate, { sort: 'best_match', minFit: 90 });
  assert.equal(res90.rankedJobs.length, 1);
  assert.equal(res90.rankedJobs[0].job.id, 1);
  assert.ok(res90.rankedJobs[0].fitEvaluation.overallScore >= 90);

  // 5. 98%+ Filter: threshold higher than all jobs returns 0 gracefully
  const res98 = rankJobsByFit(catalog, candidate, { sort: 'best_match', minFit: 98 });
  assert.equal(res98.rankedJobs.length, 0);
  assert.equal(res98.totalCount, 0);
});
