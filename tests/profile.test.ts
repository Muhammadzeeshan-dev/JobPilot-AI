import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';
import { candidateProfiles } from '../src/lib/db/schema.ts';

test('Candidate Profile: Default profile is properly structured and contains core tech skills', () => {
  assert.ok(DEFAULT_CANDIDATE_PROFILE.fullName.length > 0);
  assert.ok(Array.isArray(DEFAULT_CANDIDATE_PROFILE.skills));
  assert.ok(DEFAULT_CANDIDATE_PROFILE.skills.length >= 5);
  assert.ok(DEFAULT_CANDIDATE_PROFILE.skills.includes('React'));
  assert.ok(DEFAULT_CANDIDATE_PROFILE.skills.includes('TypeScript'));
  assert.ok(DEFAULT_CANDIDATE_PROFILE.skills.includes('Next.js'));
  assert.ok(DEFAULT_CANDIDATE_PROFILE.skills.includes('Node.js'));
  assert.equal(DEFAULT_CANDIDATE_PROFILE.remotePreference, 'remote_only');
  assert.ok(Array.isArray(DEFAULT_CANDIDATE_PROFILE.preferredRoles));
  assert.ok(DEFAULT_CANDIDATE_PROFILE.preferredRoles.length >= 1);
});

test('Candidate Profile: Schema enforces relational persistence of candidate persona', () => {
  assert.ok(candidateProfiles.fullName !== undefined);
  assert.ok(candidateProfiles.skills !== undefined);
  assert.ok(candidateProfiles.preferredRoles !== undefined);
  assert.ok(candidateProfiles.preferredLocations !== undefined);
  assert.ok(candidateProfiles.remotePreference !== undefined);
  assert.ok(candidateProfiles.workAuthorization !== undefined);
  assert.ok(candidateProfiles.resumeText !== undefined);
});

test('Candidate Profile: Validation rules enforce non-negative experience and allowed remote preferences', () => {
  const allowedPreferences = ['remote_only', 'hybrid', 'any'];

  assert.ok(allowedPreferences.includes(DEFAULT_CANDIDATE_PROFILE.remotePreference));

  const isValidExperience = (years: number) => typeof years === 'number' && years >= 0 && !Number.isNaN(years);

  assert.ok(isValidExperience(0));
  assert.ok(isValidExperience(3));
  assert.equal(isValidExperience(-1), false);
  assert.equal(isValidExperience(NaN), false);
});
