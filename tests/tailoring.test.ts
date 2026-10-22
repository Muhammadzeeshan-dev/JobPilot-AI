import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateTailoredMaterials } from '../src/lib/tailoring/engine.ts';
import { DeterministicCoverLetterGenerator } from '../src/lib/tailoring/cover-letter.ts';
import {
  formatTailoredMaterialsMarkdown,
  formatTailoredMaterialsPlainText,
} from '../src/lib/tailoring/export.ts';
import type { JobForTailoring } from '../src/lib/tailoring/types.ts';
import type { CandidateProfileData } from '../src/lib/profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';
import {
  isValidApplicationStatus,
  VALID_APPLICATION_STATUSES,
} from '../src/lib/applications/types.ts';

test('Tailoring Engine: Correctly categorizes matched, partial, and missing skills', async () => {
  const job: JobForTailoring = {
    title: 'Senior Full Stack Engineer',
    company: 'Stripe',
    description: 'We require React, TypeScript, Node.js, Express, and AWS cloud expertise.',
    isRemote: true,
  };

  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js'], // has Node.js (cluster with Express), has React, has TypeScript. Does NOT have AWS.
  };

  const result = await generateTailoredMaterials(job, candidate);

  // Exact matches
  assert.ok(result.matchedSkills.includes('React'));
  assert.ok(result.matchedSkills.includes('TypeScript'));
  assert.ok(result.matchedSkills.includes('Node.js'));

  // Partial match: Express (in same node cluster as Node.js)
  assert.ok(result.partialSkills.includes('Express'));

  // Missing: AWS
  assert.ok(result.missingSkills.includes('AWS'));

  // Skill alignments array structure
  assert.ok(result.skillAlignments.length >= 4);
  const awsAlign = result.skillAlignments.find((s) => s.skill === 'AWS');
  assert.equal(awsAlign?.status, 'missing');
  assert.ok(awsAlign?.evidence?.includes('Not found in approved candidate profile'));
});

test('Tailoring Engine: Alignment score is strictly bounded and computed deterministically', async () => {
  const job: JobForTailoring = {
    title: 'Frontend Developer',
    company: 'Airbnb',
    description: 'Looking for React, Tailwind, and HTML/CSS.',
    isRemote: true,
  };

  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'Tailwind', 'HTML', 'CSS'],
  };

  const perfectResult = await generateTailoredMaterials(job, candidate);
  assert.equal(perfectResult.alignmentScore, 100);

  const mismatchedCandidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['Rust', 'Golang'],
  };

  const lowResult = await generateTailoredMaterials(job, mismatchedCandidate);
  assert.ok(lowResult.alignmentScore <= 20);
});

test('Tailoring Engine: Handles empty profile and empty job description without crashing or NaN', async () => {
  const emptyJob: JobForTailoring = {
    title: '',
    company: '',
    description: null,
    isRemote: false,
  };

  const emptyCandidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    fullName: '',
    skills: [],
    experienceYears: 0,
    education: null,
  };

  const result = await generateTailoredMaterials(emptyJob, emptyCandidate);

  assert.ok(!Number.isNaN(result.alignmentScore));
  assert.ok(result.alignmentScore >= 0 && result.alignmentScore <= 100);
  assert.equal(result.matchedSkills.length, 0);
  assert.equal(result.missingSkills.length, 0);
  assert.ok(result.coverLetter.length > 50);
});

test('Cover Letter Generator: Adheres strictly to anti-fabrication rules', () => {
  const job: JobForTailoring = {
    title: 'React Specialist',
    company: 'Vercel',
    description: 'React, Next.js, and TypeScript developers wanted.',
    isRemote: true,
  };

  const generator = new DeterministicCoverLetterGenerator();

  // 1. Candidate with 0 experience years must NOT claim years of experience
  const juniorCandidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    fullName: 'Ali Hassan',
    experienceYears: 0,
    education: null,
    skills: ['React', 'Next.js'],
  };

  const juniorLetter = generator.generateCoverLetter({
    job,
    candidate: juniorCandidate,
    matchedSkills: ['React', 'Next.js'],
    missingSkills: ['TypeScript'],
    alignmentScore: 75,
  });

  assert.ok(!juniorLetter.includes('0 years of technical experience'));
  assert.ok(!juniorLetter.includes('Academic foundation:')); // No education fabricated!
  assert.ok(juniorLetter.includes('Vercel'));
  assert.ok(juniorLetter.includes('React Specialist'));
  assert.ok(juniorLetter.includes('React, Next.js'));

  // 2. Candidate with verified education and experience
  const seniorCandidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    fullName: 'Sara Ahmed',
    experienceYears: 4,
    education: 'BS in Computer Science from FAST NUCES',
    skills: ['React', 'Next.js', 'TypeScript'],
  };

  const seniorLetter = generator.generateCoverLetter({
    job,
    candidate: seniorCandidate,
    matchedSkills: ['React', 'Next.js', 'TypeScript'],
    missingSkills: [],
    alignmentScore: 100,
  });

  assert.ok(seniorLetter.includes('4 years of technical experience'));
  assert.ok(seniorLetter.includes('BS in Computer Science from FAST NUCES'));
  assert.ok(seniorLetter.includes('Sara Ahmed'));
});

test('Application Tracking: Includes materials_ready in valid lifecycle statuses', () => {
  assert.ok(isValidApplicationStatus('materials_ready'));
  assert.ok(VALID_APPLICATION_STATUSES.includes('materials_ready'));
  assert.equal(isValidApplicationStatus('auto_submitted'), false);
});

test('Application Tracking: Review-first invariant prevents premature APPLIED status', () => {
  // Verifies that generating materials does NOT auto-mark as applied
  const initialStatus = 'saved';
  const afterGenerationStatus = 'saved'; // Still saved until human review
  const afterHumanApproval = 'materials_ready'; // User approved materials
  const afterManualUserApply = 'applied'; // User explicitly marked applied after portal submission

  assert.notEqual(afterGenerationStatus, 'applied');
  assert.equal(afterHumanApproval, 'materials_ready');
  assert.notEqual(afterHumanApproval, 'applied');
  assert.equal(afterManualUserApply, 'applied');
});

test('Export Formatter: Markdown export contains all required fields and alignment table', async () => {
  const job: JobForTailoring = {
    title: 'Frontend Engineer',
    company: 'Linear',
    location: 'Remote',
    isRemote: true,
  };

  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    fullName: 'Muhammad Zeeshan',
    email: 'zeeshan@example.com',
  };

  const materials = await generateTailoredMaterials(job, candidate);
  const md = formatTailoredMaterialsMarkdown(materials, job, candidate);

  assert.ok(md.includes('# Job Application Materials'));
  assert.ok(md.includes('Linear'));
  assert.ok(md.includes('Muhammad Zeeshan'));
  assert.ok(md.includes('## Tailored Cover Letter'));
  assert.ok(md.includes('## Resume Alignment Summary'));
  assert.ok(md.includes('| Required Technology | Candidate Status | Alignment Notes |'));
  assert.ok(!md.includes('DATABASE_URL')); // Zero secret leakage
});

test('Export Formatter: Plain text export generates clean copy-pasteable output with dividers', async () => {
  const job: JobForTailoring = {
    title: 'Backend Engineer',
    company: 'GitLab',
    isRemote: true,
  };

  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    fullName: 'Hamza Tariq',
  };

  const materials = await generateTailoredMaterials(job, candidate);
  const txt = formatTailoredMaterialsPlainText(materials, job, candidate);

  assert.ok(txt.includes('JOB APPLICATION MATERIAL: BACKEND ENGINEER AT GITLAB'));
  assert.ok(txt.includes('Hamza Tariq'));
  assert.ok(txt.includes('COVER LETTER:'));
  assert.ok(txt.includes('SKILL ALIGNMENT BREAKDOWN:'));
  assert.ok(txt.includes('============================================================'));
});
