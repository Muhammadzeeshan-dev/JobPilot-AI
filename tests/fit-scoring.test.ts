import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateJobFitScore, evaluateJobFit } from '../src/lib/matching/engine.ts';
import type { CandidateProfileData } from '../src/lib/profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';

test('Fit Scoring: High match for candidate with matching stack, remote preference, and confirmed eligibility', () => {
  const job = {
    id: 101,
    title: 'Senior Full Stack React Engineer',
    company: 'TechCorp International',
    location: 'Remote Worldwide',
    isRemote: true,
    jobType: 'Full-time',
    description: 'We are seeking an engineer proficient in React, TypeScript, Next.js, Node.js, and PostgreSQL.',
    eligibilityStatus: 'confirmed' as const,
  };

  const candidateProfile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Next.js', 'Node.js', 'PostgreSQL'],
    preferredRoles: ['Full Stack Engineer', 'React Developer'],
    remotePreference: 'remote_only',
  };

  const result = calculateJobFitScore(job, candidateProfile);

  assert.equal(typeof result.overallScore, 'number');
  assert.ok(result.overallScore >= 80, `Expected strong match >= 80, got ${result.overallScore}`);
  assert.equal(result.grade, 'strong_match');
  assert.equal(result.skillScore, 100);
  assert.equal(result.remoteScore, 100);
  assert.equal(result.eligibilityScore, 100);
  assert.ok(result.matchedSkills.includes('React'));
  assert.ok(result.matchedSkills.includes('TypeScript'));
  assert.equal(result.missingSkills.length, 0);
  assert.ok(result.reasons.some((r) => r.type === 'match' && r.category === 'skill'));
  assert.ok(result.reasons.some((r) => r.type === 'match' && r.category === 'eligibility'));
});

test('Fit Scoring: Hard veto caps score at <= 12 and issues disqualification warning when not eligible', () => {
  const geogatedJob = {
    id: 102,
    title: 'Full Stack React Engineer (US Citizens Only - Top Secret Clearance)',
    company: 'Defense Systems Inc',
    location: 'Washington, DC (Remote within US)',
    isRemote: true,
    description: 'Must have active security clearance and reside in the US. Stack: React, TypeScript, Node.js.',
    eligibilityStatus: 'not_eligible' as const,
  };

  const candidateProfile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js'],
    preferredRoles: ['React Engineer'],
    remotePreference: 'remote_only',
  };

  const result = calculateJobFitScore(geogatedJob, candidateProfile);

  assert.ok(
    result.overallScore <= 12,
    `Hard veto must cap score at <= 12 for not_eligible jobs, got ${result.overallScore}`
  );
  assert.equal(result.grade, 'low_match');
  assert.equal(result.eligibilityScore, 0);
  assert.ok(result.reasons.some((r) => r.type === 'mismatch' && r.category === 'eligibility'));
  assert.ok(
    result.warnings.some((w) => w.includes('DISQUALIFIED') || w.includes('not meet mandatory location')),
    'Expected disqualification warning in output'
  );
});

test('Fit Scoring: Detects missing skills and provides transparent candidate warnings', () => {
  const job = {
    id: 103,
    title: 'Backend Systems Architect',
    company: 'Cloud Scale Inc',
    isRemote: true,
    description: 'Requires extensive experience with Rust, Golang, Kubernetes, Docker, and CI/CD pipelines.',
    eligibilityStatus: 'confirmed' as const,
  };

  const candidateProfile: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'JavaScript', 'HTML', 'CSS'],
    preferredRoles: ['Frontend Developer'],
  };

  const result = calculateJobFitScore(job, candidateProfile);

  assert.ok(result.skillScore === 0, `Expected skillScore of 0, got ${result.skillScore}`);
  assert.ok(result.missingSkills.length >= 3, 'Should list missing skills');
  assert.ok(
    result.warnings.some((w) => w.includes('not found in candidate profile')),
    'Should issue explicit warning about missing technologies'
  );
});

test('Fit Scoring: Handles missing description, null location, and unknown eligibility safely without NaN', () => {
  const barebonesJob = {
    id: 104,
    title: 'Web Developer',
    company: 'Generic Agency',
    location: null,
    isRemote: false,
    description: null,
    eligibilityStatus: 'unknown' as const,
  };

  const result = calculateJobFitScore(barebonesJob, DEFAULT_CANDIDATE_PROFILE);

  assert.ok(!Number.isNaN(result.overallScore), 'Overall score must not be NaN');
  assert.ok(!Number.isNaN(result.skillScore), 'Skill score must not be NaN');
  assert.ok(!Number.isNaN(result.roleScore), 'Role score must not be NaN');
  assert.ok(!Number.isNaN(result.remoteScore), 'Remote score must not be NaN');
  assert.ok(!Number.isNaN(result.eligibilityScore), 'Eligibility score must not be NaN');
  assert.ok(result.overallScore >= 0 && result.overallScore <= 100);
  assert.ok(result.reasons.some((r) => r.type === 'unknown'));
});

test('Fit Scoring: Word boundary safety distinguishes Java from JavaScript and C++ properly', () => {
  const javaJob = {
    title: 'Enterprise Java Spring Boot Engineer',
    company: 'Mega Corp',
    isRemote: true,
    description: 'Core Java microservices, Spring Boot, Maven, SQL.',
    eligibilityStatus: 'confirmed' as const,
  };

  const jsCandidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['JavaScript'], // Has JavaScript, NOT Java
  };

  const result = calculateJobFitScore(javaJob, jsCandidate);
  assert.ok(
    !result.matchedSkills.includes('JavaScript'),
    'Should not match JavaScript when only Java was mentioned'
  );
  assert.ok(
    result.missingSkills.includes('Java'),
    'Java should be flagged as missing'
  );
});

test('Fit Scoring: Alias evaluateJobFit produces identical results to calculateJobFitScore', () => {
  const job = {
    title: 'Junior React Developer',
    company: 'StartUp',
    isRemote: true,
    eligibilityStatus: 'confirmed' as const,
  };

  const r1 = calculateJobFitScore(job, DEFAULT_CANDIDATE_PROFILE);
  const r2 = evaluateJobFit(job, DEFAULT_CANDIDATE_PROFILE);

  assert.deepEqual(r1, r2);
});

test('Fit Scoring: Distinguishes exact matched skills, partial cluster skills, and missing skills', () => {
  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'PostgreSQL'],
    preferredRoles: ['Frontend Engineer'],
    remotePreference: 'remote_only',
  };

  const job = {
    title: 'Full Stack Engineer',
    company: 'NextGen',
    isRemote: true,
    description: 'Stack: React, TypeScript, MySQL, Python, and Redis.',
    eligibilityStatus: 'confirmed' as const,
  };

  const result = calculateJobFitScore(job, candidate);

  // 1. Exact skills
  assert.ok(result.matchedSkills.includes('React'), 'React must be an exact match');
  assert.ok(result.matchedSkills.includes('TypeScript'), 'TypeScript must be an exact match');
  assert.equal(result.matchedSkills.length, 2);

  // 2. Partial / related cluster skills
  assert.ok(result.partialSkills.includes('MySQL'), 'MySQL must be identified as related via sql cluster');
  assert.ok(!result.matchedSkills.includes('MySQL'), 'Partial skill must NEVER be converted to an exact match');

  // 3. Missing skills (skills not present in candidate profile)
  assert.ok(result.missingSkills.includes('MySQL'), 'MySQL is missing from candidate profile');
  assert.ok(result.missingSkills.includes('Python'), 'Python is missing from candidate profile');
  assert.ok(result.missingSkills.includes('Redis'), 'Redis is missing from candidate profile');

  // 4. Completely missing skills (neither exact nor related)
  const completelyMissing = result.missingSkills.filter((s) => !result.partialSkills.includes(s));
  assert.ok(completelyMissing.includes('Python'));
  assert.ok(completelyMissing.includes('Redis'));
  assert.ok(!completelyMissing.includes('MySQL'), 'MySQL has related cluster experience, so not completely missing');

  // 5. Strict safety - exact matches are never in missing/partial, partial never in matched
  for (const skill of result.matchedSkills) {
    assert.ok(!result.partialSkills.includes(skill), `${skill} cannot be both matched and partial`);
    assert.ok(!result.missingSkills.includes(skill), `${skill} cannot be both matched and missing`);
  }
  for (const skill of result.partialSkills) {
    assert.ok(!result.matchedSkills.includes(skill), `${skill} cannot be both partial and matched`);
  }

  // 6. Reasons distinction
  assert.ok(result.reasons.some((r) => r.type === 'match' && r.category === 'skill'));
  assert.ok(result.reasons.some((r) => r.type === 'partial' && r.category === 'skill'));
  assert.ok(result.warnings.some((w) => w.includes('Python') || w.includes('Redis')));
});

test('Fit Scoring: Transparent reason generation for role, remote, and eligibility without false claims', () => {
  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['JavaScript'],
    preferredRoles: ['Frontend Developer'],
    remotePreference: 'remote_only',
  };

  // Job with mismatch on role (Accountant), remote (on-site), and unknown eligibility
  const nonMatchingJob = {
    title: 'Senior Accountant',
    company: 'FinAudit LLC',
    location: 'Chicago, IL',
    isRemote: false,
    description: 'Corporate tax and bookkeeping vacancy.',
    eligibilityStatus: 'unknown' as const,
  };

  const result = calculateJobFitScore(nonMatchingJob, candidate);

  // Never claims eligibility when unknown
  assert.equal(result.eligibilityScore, 50);
  assert.ok(result.reasons.some((r) => r.type === 'unknown' && r.category === 'eligibility'));
  assert.ok(result.warnings.some((w) => w.includes('Verify exact international contracting')));

  // Role mismatch
  assert.ok(result.reasons.some((r) => r.type === 'mismatch' && r.category === 'role'));

  // Remote mismatch
  assert.equal(result.remoteScore, 10);
  assert.ok(result.reasons.some((r) => r.type === 'mismatch' && r.category === 'remote'));
  assert.ok(result.warnings.some((w) => w.includes('Workplace model may require local presence')));
});
