import test from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePakistanEligibility } from '../src/lib/normalization/eligibility.ts';

test('Eligibility: Rejects US-only and citizenship restrictions as not_eligible', () => {
  const result = evaluatePakistanEligibility({
    title: 'Senior Cloud Engineer (Remote)',
    location: 'Remote - US Only',
    description:
      'We are hiring a senior engineer. Must be a US citizen and hold active security clearance. No sponsorship available.',
  });

  assert.equal(result.status, 'not_eligible');
  assert.equal(result.confidence, 95);
  assert.ok(result.reasons.some((r) => r.includes('US citizens') || r.includes('security clearance')));
  assert.ok(result.evidence.matchedExclusions.length > 0);
});

test('Eligibility: Confirms Pakistan-specific and South Asia regional listings', () => {
  const result = evaluatePakistanEligibility({
    title: 'Full-Stack Developer',
    location: 'Remote (Pakistan / South Asia)',
    description:
      'We are expanding our engineering team in South Asia. Open to applicants residing in Pakistan. Async culture.',
  });

  assert.equal(result.status, 'confirmed');
  assert.equal(result.confidence, 90);
  assert.ok(result.reasons.some((r) => r.includes('Pakistan')));
  assert.ok(result.evidence.matchedInclusions.includes('explicit_pakistan_mention'));
});

test('Eligibility: Evaluates universal global remote listings as likely (not confirmed)', () => {
  const result = evaluatePakistanEligibility({
    title: 'Staff Infrastructure Engineer',
    location: 'Worldwide Remote',
    description:
      'Work from anywhere in the world. We hire full-time employees and independent B2B contractors globally via Deel. Async-first team.',
  });

  // Must be 'likely', NOT 'confirmed'
  assert.equal(result.status, 'likely');
  assert.equal(result.confidence, 70);
  assert.ok(result.evidence.matchedContractorSignals.length > 0);
  assert.ok(result.reasons.some((r) => r.includes('universal global remote')));
});

test('Eligibility: Generic remote label strictly returns unknown', () => {
  const result = evaluatePakistanEligibility({
    title: 'Frontend Developer',
    location: 'Remote',
    description:
      'Join our team to build web applications using React and Next.js. Competitive salary and benefits.',
  });

  // Never assume generic remote is Pakistan-eligible
  assert.equal(result.status, 'unknown');
  assert.equal(result.confidence, 25);
  assert.ok(result.reasons.some((r) => r.includes('generic "remote" label')));
  assert.equal(result.evidence.matchedInclusions.length, 0);
  assert.equal(result.evidence.matchedExclusions.length, 0);
});

test('Eligibility: Detects and resolves contradictory evidence as not_eligible', () => {
  const contradictoryJob = {
    title: 'Lead Architect',
    location: 'Global Remote / Worldwide', // Claims worldwide
    description:
      'This role is open to global talent, however candidates must reside in the United States and have permanent work authorization without sponsorship.', // Excludes non-US
  };

  const result = evaluatePakistanEligibility(contradictoryJob);

  assert.equal(result.status, 'not_eligible');
  assert.ok(result.evidence.contradictionsFound.length > 0);
  assert.ok(result.evidence.contradictionsFound[0].includes('Worldwide/Global Remote'));
});

test('Eligibility: Handles missing location, tags, and nullable publication dates gracefully', () => {
  const sparseJob = {
    title: 'Junior QA Tester',
    location: null,
    description: null,
    rawTags: null,
  };

  const result = evaluatePakistanEligibility(sparseJob);

  assert.equal(result.status, 'unknown');
  assert.ok(result.reasons.some((r) => r.includes('No location, remote policy')));
});
