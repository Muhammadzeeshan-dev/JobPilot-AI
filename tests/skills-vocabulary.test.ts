import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractSkillsFromText,
  extractMentionedSkills,
  normalizeToCanonicalSkill,
  normalizeCandidateSkills,
  CANONICAL_SKILLS,
  SKILL_CLUSTERS,
} from '../src/lib/matching/keywords.ts';
import { calculateJobFitScore } from '../src/lib/matching/engine.ts';
import { generateTailoredMaterials } from '../src/lib/tailoring/engine.ts';
import type { CandidateProfileData } from '../src/lib/profile/types.ts';
import { DEFAULT_CANDIDATE_PROFILE } from '../src/lib/profile/types.ts';
import { formatJobDescription } from '../src/lib/normalization/text.ts';

test('Skills Vocabulary: Contains all 48 canonical skills', () => {
  assert.equal(CANONICAL_SKILLS.length, 48);
  assert.ok(CANONICAL_SKILLS.includes('React'));
  assert.ok(CANONICAL_SKILLS.includes('Node.js'));
  assert.ok(CANONICAL_SKILLS.includes('Python'));
  assert.ok(CANONICAL_SKILLS.includes('Java'));
  assert.ok(CANONICAL_SKILLS.includes('JavaScript'));
  assert.ok(CANONICAL_SKILLS.includes('TypeScript'));
  assert.ok(CANONICAL_SKILLS.includes('MongoDB'));
  assert.ok(CANONICAL_SKILLS.includes('PostgreSQL'));
  assert.ok(CANONICAL_SKILLS.includes('Azure'));
  assert.ok(CANONICAL_SKILLS.includes('GCP'));
  assert.ok(CANONICAL_SKILLS.includes('C#'));
  assert.ok(CANONICAL_SKILLS.includes('.NET'));
  assert.ok(CANONICAL_SKILLS.includes('FastAPI'));
  assert.ok(CANONICAL_SKILLS.includes('Django'));
  assert.ok(CANONICAL_SKILLS.includes('Express'));
  assert.ok(CANONICAL_SKILLS.includes('Nest.js'));
  assert.ok(CANONICAL_SKILLS.includes('Redux'));
  assert.ok(CANONICAL_SKILLS.includes('Jest'));
  assert.ok(CANONICAL_SKILLS.includes('Playwright'));
  assert.ok(CANONICAL_SKILLS.includes('Spring Boot'));
});

test('Skills Vocabulary: Accurately extracts canonical exact match technologies', () => {
  const text = `
    Required Stack: React, Node.js, Python, Java, JavaScript, TypeScript, MongoDB, and PostgreSQL.
  `;
  const skills = extractSkillsFromText(text);

  assert.ok(skills.includes('React'));
  assert.ok(skills.includes('Node.js'));
  assert.ok(skills.includes('Python'));
  assert.ok(skills.includes('Java'));
  assert.ok(skills.includes('JavaScript'));
  assert.ok(skills.includes('TypeScript'));
  assert.ok(skills.includes('MongoDB'));
  assert.ok(skills.includes('PostgreSQL'));
});

test('Skills Vocabulary: Accurately extracts previously missing technologies in both matching and tailoring', async () => {
  const text = `
    Enterprise stack includes Azure and GCP cloud environments, C# with .NET backends,
    FastAPI and Django services, Express and Nest.js microservices, Redux state management,
    automated testing with Jest and Playwright, and legacy Spring Boot services.
  `;

  // 1. Core text extraction
  const skills = extractSkillsFromText(text);
  const previouslyMissing = [
    'Azure',
    'GCP',
    'C#',
    '.NET',
    'FastAPI',
    'Django',
    'Express',
    'Nest.js',
    'Redux',
    'Jest',
    'Playwright',
    'Spring Boot',
  ];

  for (const tech of previouslyMissing) {
    assert.ok(skills.includes(tech), `Failed to extract previously missing technology: ${tech}`);
  }

  // 2. Matching Engine Job Fit Evaluation
  const job = {
    title: 'Senior Enterprise Systems Engineer',
    company: 'FinTech Global',
    isRemote: true,
    description: text,
    eligibilityStatus: 'confirmed' as const,
  };

  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: previouslyMissing,
  };

  const fitResult = calculateJobFitScore(job, candidate);
  for (const tech of previouslyMissing) {
    assert.ok(
      fitResult.matchedSkills.includes(tech),
      `Matching engine failed to match recognized skill: ${tech}`
    );
  }
  assert.equal(fitResult.missingSkills.length, 0);
  assert.equal(fitResult.skillScore, 100);

  // 3. Tailoring Engine Alignment
  const tailoringResult = await generateTailoredMaterials(job, candidate);
  for (const tech of previouslyMissing) {
    assert.ok(
      tailoringResult.matchedSkills.includes(tech),
      `Tailoring engine failed to match recognized skill: ${tech}`
    );
  }
  assert.equal(tailoringResult.missingSkills.length, 0);
  assert.equal(tailoringResult.alignmentScore, 100);
});

test('Skills Vocabulary: Sensible alias resolution maps non-standard terms to canonical names', () => {
  // Single alias normalizations
  assert.equal(normalizeToCanonicalSkill('Node'), 'Node.js');
  assert.equal(normalizeToCanonicalSkill('node'), 'Node.js');
  assert.equal(normalizeToCanonicalSkill('NodeJS'), 'Node.js');
  assert.equal(normalizeToCanonicalSkill('Next'), 'Next.js');
  assert.equal(normalizeToCanonicalSkill('nextjs'), 'Next.js');
  assert.equal(normalizeToCanonicalSkill('Postgres'), 'PostgreSQL');
  assert.equal(normalizeToCanonicalSkill('postgres'), 'PostgreSQL');
  assert.equal(normalizeToCanonicalSkill('psql'), 'PostgreSQL');
  assert.equal(normalizeToCanonicalSkill('Golang'), 'Go');
  assert.equal(normalizeToCanonicalSkill('golang'), 'Go');
  assert.equal(normalizeToCanonicalSkill('c#'), 'C#');
  assert.equal(normalizeToCanonicalSkill('CSharp'), 'C#');
  assert.equal(normalizeToCanonicalSkill('Dotnet'), '.NET');
  assert.equal(normalizeToCanonicalSkill('dotnet core'), '.NET');
  assert.equal(normalizeToCanonicalSkill('Tailwind CSS'), 'Tailwind');
  assert.equal(normalizeToCanonicalSkill('K8s'), 'Kubernetes');
  assert.equal(normalizeToCanonicalSkill('REST APIs'), 'REST');

  // Candidate skills array normalization with composite expansion
  const candidateRawSkills = ['Node', 'Next', 'Postgres', 'Tailwind CSS', 'HTML/CSS', 'CustomTech'];
  const normalized = normalizeCandidateSkills(candidateRawSkills);

  assert.deepEqual(normalized, [
    'Node.js',
    'Next.js',
    'PostgreSQL',
    'Tailwind',
    'HTML',
    'CSS',
    'CustomTech',
  ]);
});

test('Skills Vocabulary: False-positive protection prevents single letter C from matching arbitrary text', () => {
  // Prose text loaded with occurrences of the letter 'C' and 'c'
  const generalProse = `
    Established in 2004, OLIVER is the world's first and only specialist in designing,
    building, and running bespoke in-house agencies and marketing ecosystems for brands.
    We partner with over 300 clients in 40+ countries and counting. Our unique model
    delivers speed, efficiency, and high-impact creative work across digital, social,
    and experiential channels.
  `;

  const skillsInProse = extractSkillsFromText(generalProse);
  assert.ok(!skillsInProse.includes('C'), 'Letter C must NOT match arbitrary words containing c');
  assert.equal(skillsInProse.length, 0, 'No technical skills should be falsely detected in marketing prose');

  // Candidate with C# and .NET must NOT trigger C
  const csharpText = 'Looking for a Senior C# and .NET developer with ASP.NET experience.';
  const csharpSkills = extractSkillsFromText(csharpText);
  assert.ok(csharpSkills.includes('C#'));
  assert.ok(csharpSkills.includes('.NET'));
  assert.ok(!csharpSkills.includes('C'), 'C# listing must NOT falsely trigger C');

  // C++ must NOT trigger C
  const cppText = 'High-frequency trading systems built with modern C++ and Linux.';
  const cppSkills = extractSkillsFromText(cppText);
  assert.ok(cppSkills.includes('C++'));
  assert.ok(cppSkills.includes('Linux'));
  assert.ok(!cppSkills.includes('C'), 'C++ listing must NOT falsely trigger C');

  // Intentional C language detection works when explicitly referenced
  const explicitCText = 'Embedded systems requiring C programming and C/C++ firmware development.';
  const explicitCSkills = extractSkillsFromText(explicitCText);
  assert.ok(explicitCSkills.includes('C'), 'Explicit C programming must be recognized');
  assert.ok(explicitCSkills.includes('C++'), 'C/C++ must also be recognized');
});

test('Skills Vocabulary: Punctuation-sensitive technologies match accurately without false positives', () => {
  const punctuationText = `
    Tech Stack:
    - Language: C# and C++
    - Runtime: .NET Core and Node.js
    - Frameworks: Next.js and Nest.js
    - Integration: CI/CD automation and REST APIs
  `;

  const skills = extractSkillsFromText(punctuationText);

  assert.ok(skills.includes('C#'));
  assert.ok(skills.includes('C++'));
  assert.ok(skills.includes('.NET'));
  assert.ok(skills.includes('Node.js'));
  assert.ok(skills.includes('Next.js'));
  assert.ok(skills.includes('Nest.js'));
  assert.ok(skills.includes('CI/CD'));
  assert.ok(skills.includes('REST'));

  // Negative tests for punctuation edge cases
  const negativeText = 'We use internet subnet connection and magnet tools. No dotnet here.';
  const negativeSkills = extractSkillsFromText(negativeText);
  assert.ok(!negativeSkills.includes('.NET'), '.NET must NOT match subnet or internet');

  const javaBoundaryText = 'Senior JavaScript developer with React and TypeScript.';
  const javaSkills = extractSkillsFromText(javaBoundaryText);
  assert.ok(!javaSkills.includes('Java'), 'JavaScript must NOT falsely match Java');

  const sqlBoundaryText = 'PostgreSQL and MySQL database administration.';
  const sqlSkills = extractSkillsFromText(sqlBoundaryText);
  assert.ok(sqlSkills.includes('PostgreSQL'));
  assert.ok(sqlSkills.includes('MySQL'));
  assert.ok(!sqlSkills.includes('SQL'), 'SQL must NOT match inside PostgreSQL or MySQL');
});

test('Skills Vocabulary: Matching and tailoring consistency on identical inputs', async () => {
  const jobText = `
    We are hiring a Full Stack Engineer experienced with:
    React, TypeScript, Node.js, Express, PostgreSQL, Docker, and AWS.
  `;

  const job = {
    title: 'Full Stack Engineer',
    company: 'ConsistencyCorp',
    isRemote: true,
    description: jobText,
    eligibilityStatus: 'confirmed' as const,
  };

  const matchingDetected = extractMentionedSkills(jobText);
  const tailoringDetected = extractSkillsFromText(jobText);

  // Both engines must detect the exact same canonical skills
  assert.deepEqual(matchingDetected, tailoringDetected);
  assert.deepEqual(matchingDetected.sort(), [
    'AWS',
    'Docker',
    'Express',
    'Node.js',
    'PostgreSQL',
    'React',
    'TypeScript',
  ]);

  // Candidate with partial stack
  const candidate: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL'], // Does NOT have Express, Docker, AWS
  };

  const fitResult = calculateJobFitScore(job, candidate);
  const tailoringResult = await generateTailoredMaterials(job, candidate);

  // Exact matches must be identical
  assert.deepEqual(fitResult.matchedSkills.sort(), tailoringResult.matchedSkills.sort());
  assert.deepEqual(fitResult.matchedSkills.sort(), ['Node.js', 'PostgreSQL', 'React', 'TypeScript']);

  // Missing skills consistency:
  // Matching counts Express as missing because matching evaluates direct candidate skills
  assert.ok(fitResult.missingSkills.includes('Express'));
  assert.ok(fitResult.missingSkills.includes('Docker'));
  assert.ok(fitResult.missingSkills.includes('AWS'));

  // Tailoring distinguishes between partial cluster match (Express via Node.js) and missing skills (Docker, AWS)
  assert.ok(tailoringResult.partialSkills.includes('Express'), 'Express should be recognized as partial cluster match');
  assert.ok(tailoringResult.missingSkills.includes('Docker'), 'Docker should be recognized as missing');
  assert.ok(tailoringResult.missingSkills.includes('AWS'), 'AWS should be recognized as missing');
  assert.ok(!tailoringResult.matchedSkills.includes('Express'), 'Partial match must NOT be inflated to an exact match');
});

test('Skills Vocabulary: Related skill clusters strictly maintain exact vs partial distinction', async () => {
  // Candidate ONLY has Next.js (frontend cluster), NOT React
  const candidateWithNextOnly: CandidateProfileData = {
    ...DEFAULT_CANDIDATE_PROFILE,
    skills: ['Next.js'],
  };

  const reactJob = {
    title: 'React Specialist',
    company: 'UI Lab',
    isRemote: true,
    description: 'Must have strong hands-on experience with React.',
    eligibilityStatus: 'confirmed' as const,
  };

  // 1. Tailoring check
  const tailoring = await generateTailoredMaterials(reactJob, candidateWithNextOnly);
  assert.ok(
    !tailoring.matchedSkills.includes('React'),
    'React must NOT silently become an exact match when candidate only has Next.js'
  );
  assert.ok(
    tailoring.partialSkills.includes('React'),
    'React should be categorized as a partial match via Next.js cluster'
  );
  const reactAlignment = tailoring.skillAlignments.find((a) => a.skill === 'React');
  assert.equal(reactAlignment?.status, 'partial');
  assert.ok(reactAlignment?.evidence?.includes('Next.js'));

  // 2. Matching check
  const fit = calculateJobFitScore(reactJob, candidateWithNextOnly);
  assert.ok(
    !fit.matchedSkills.includes('React'),
    'Matching engine must not grant direct skill match for missing React'
  );
  assert.ok(fit.missingSkills.includes('React'));
});

test('Skills Vocabulary: Real OLIVER job maintains intact HTML-formatting and produces 0 false skill matches', () => {
  // Real DB content from job 1190 (Senior Social Designer - 12 month FTC at OLIVER, Arbeitnow)
  const rawOliverDescription = `&lt;div class=&quot;content-intro&quot;&gt;&lt;p&gt;&lt;span data-contrast=&quot;auto&quot;&gt;Established in 2004, &lt;/span&gt;&lt;strong&gt;&lt;span data-contrast=&quot;none&quot;&gt;OLIVER&lt;/span&gt;&lt;/strong&gt;&lt;span data-contrast=&quot;auto&quot;&gt; is the world’s first and only specialist in designing, building, and running bespoke in-house agencies and marketing ecosystems for brands. We partner with over 300 clients in 40+ countries and counting. Our unique model delivers speed, efficiency, and high-impact creative work across digital, social, and experiential channels.&lt;/span&gt;&lt;/p&gt;`;

  // 1. Verify HTML formatting is clean and intact
  const formatted = formatJobDescription(rawOliverDescription);
  assert.ok(!formatted.includes('&lt;'), 'Must not contain encoded &lt; entities');
  assert.ok(!formatted.includes('&quot;'), 'Must not contain encoded &quot; entities');
  assert.ok(!formatted.includes('<div'), 'Must not contain raw HTML div tags');
  assert.ok(!formatted.includes('<span'), 'Must not contain raw HTML span tags');
  assert.ok(
    formatted.startsWith('Established in 2004, OLIVER is the world’s first and only specialist'),
    'Should format cleanly to human-readable text'
  );

  // 2. Verify skill extraction produces 0 false positives on marketing/design prose
  const detectedSkills = extractSkillsFromText(formatted);
  assert.equal(detectedSkills.length, 0, 'Design role description should not trigger phantom tech skills');
  assert.ok(!detectedSkills.includes('C'), 'Must not trigger C');
  assert.ok(!detectedSkills.includes('Go'), 'Must not trigger Go');
  assert.ok(!detectedSkills.includes('Rust'), 'Must not trigger Rust');
});

