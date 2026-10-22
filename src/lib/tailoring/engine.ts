import type { CandidateProfileData } from '../profile/types.ts';
import type {
  JobForTailoring,
  TailoredMaterialsResult,
  SkillAlignmentItem,
  CoverLetterGenerator,
} from './types.ts';
import { defaultCoverLetterGenerator } from './cover-letter.ts';

const RECOGNIZED_TECH_KEYWORDS = [
  'React',
  'Next.js',
  'TypeScript',
  'JavaScript',
  'Node.js',
  'Express',
  'Nest.js',
  'Python',
  'Django',
  'FastAPI',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'SQL',
  'GraphQL',
  'REST',
  'Docker',
  'Kubernetes',
  'AWS',
  'GCP',
  'Azure',
  'Git',
  'CI/CD',
  'Tailwind',
  'CSS',
  'HTML',
  'Redux',
  'Vue',
  'Angular',
  'Java',
  'Spring Boot',
  'C++',
  'C#',
  '.NET',
  'Go',
  'Golang',
  'Rust',
  'PHP',
  'Laravel',
  'Linux',
  'Jest',
  'Playwright',
];

// Related skill clusters to identify partial matches
const SKILL_CLUSTERS: Record<string, string[]> = {
  sql: ['postgresql', 'mysql', 'sqlite', 'sql'],
  node: ['node.js', 'express', 'nest.js', 'javascript', 'typescript'],
  frontend: ['react', 'next.js', 'vue', 'angular', 'javascript', 'typescript', 'html', 'css'],
  backend: ['node.js', 'python', 'go', 'golang', 'rust', 'java', 'c#', 'php'],
  cloud: ['aws', 'gcp', 'azure', 'docker', 'kubernetes'],
};

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Scans text for presence of technical skills using bounded word boundaries.
 */
function extractJobSkills(text: string): string[] {
  if (!text) return [];
  const mentioned: string[] = [];

  for (const kw of RECOGNIZED_TECH_KEYWORDS) {
    let pattern: RegExp;
    if (kw === 'C++') {
      pattern = /(?:^|\s)c\+\+(?:[\s,.;:!?]|$)/i;
    } else if (kw === 'CI/CD') {
      pattern = /\bci\s*\/\s*cd\b/i;
    } else if (kw === 'REST') {
      pattern = /\brest(?:ful)?(?:\s+api)?\b/i;
    } else if (kw === 'C#') {
      pattern = /(?:^|\s)c#(?:[\s,.;:!?]|$)/i;
    } else if (kw === '.NET') {
      pattern = /(?:^|\s)\.net(?:[\s,.;:!?]|$)/i;
    } else {
      pattern = new RegExp(`\\b${escapeRegex(kw)}\\b`, 'i');
    }

    if (pattern.test(text)) {
      mentioned.push(kw);
    }
  }

  return mentioned;
}

/**
 * Deterministic tailoring engine comparing job requirements against verified candidate profile.
 * Produces structured alignment and generates personalized cover letters without AI hallucinations.
 */
export async function generateTailoredMaterials(
  job: JobForTailoring,
  candidate: CandidateProfileData,
  generator: CoverLetterGenerator = defaultCoverLetterGenerator
): Promise<TailoredMaterialsResult> {
  const combinedJobText = `${job.title}\n${job.description ?? ''}\n${job.location ?? ''}`;
  const jobMentionedSkills = extractJobSkills(combinedJobText);

  const candidateSkillsLower = new Map<string, string>();
  for (const s of candidate.skills) {
    candidateSkillsLower.set(s.toLowerCase(), s);
  }

  const matchedSkills: string[] = [];
  const partialSkills: string[] = [];
  const missingSkills: string[] = [];
  const skillAlignments: SkillAlignmentItem[] = [];

  // 1. Evaluate job requirements against candidate skills
  for (const required of jobMentionedSkills) {
    const reqLower = required.toLowerCase();

    if (candidateSkillsLower.has(reqLower)) {
      // Direct Match
      const originalCandidateSkill = candidateSkillsLower.get(reqLower)!;
      matchedSkills.push(originalCandidateSkill);
      skillAlignments.push({
        skill: required,
        status: 'match',
        evidence: `Directly present in candidate profile: "${originalCandidateSkill}"`,
      });
    } else {
      // Check for partial cluster match
      let isPartial = false;
      for (const [, clusterMembers] of Object.entries(SKILL_CLUSTERS)) {
        if (clusterMembers.includes(reqLower)) {
          const matchingClusterSkill = clusterMembers.find((m) => candidateSkillsLower.has(m));
          if (matchingClusterSkill) {
            const originalSkill = candidateSkillsLower.get(matchingClusterSkill)!;
            partialSkills.push(required);
            skillAlignments.push({
              skill: required,
              status: 'partial',
              evidence: `Related cluster experience via "${originalSkill}"`,
            });
            isPartial = true;
            break;
          }
        }
      }

      if (!isPartial) {
        missingSkills.push(required);
        skillAlignments.push({
          skill: required,
          status: 'missing',
          evidence: 'Not found in approved candidate profile',
        });
      }
    }
  }

  // 2. Compute Alignment Score
  let alignmentScore = 50;
  if (jobMentionedSkills.length > 0) {
    const matchPoints = matchedSkills.length * 1.0 + partialSkills.length * 0.5;
    alignmentScore = Math.min(100, Math.round((matchPoints / jobMentionedSkills.length) * 100));
  } else {
    // If no specific tech was mentioned in the post, baseline is neutral
    alignmentScore = candidate.skills.length > 0 ? 70 : 50;
  }

  // 3. Candidate Evidence Statements (Strictly verified)
  const candidateEvidence: string[] = [];
  if (candidate.fullName) {
    candidateEvidence.push(`Candidate: ${candidate.fullName}`);
  }
  if (candidate.experienceYears && candidate.experienceYears > 0) {
    candidateEvidence.push(`Verified Experience: ${candidate.experienceYears} year(s)`);
  }
  if (candidate.education) {
    candidateEvidence.push(`Verified Education: ${candidate.education}`);
  }
  if (matchedSkills.length > 0) {
    candidateEvidence.push(`Direct Skills Match: ${matchedSkills.join(', ')}`);
  }
  if (partialSkills.length > 0) {
    candidateEvidence.push(`Transferable Skills: ${partialSkills.join(', ')}`);
  }
  if (candidate.workAuthorization) {
    candidateEvidence.push(`Work Authorization: ${candidate.workAuthorization}`);
  }

  // 4. Warnings
  const warnings: string[] = [];
  if (missingSkills.length > 0) {
    warnings.push(
      `Candidate has not verified experience with: ${missingSkills.slice(0, 4).join(', ')}${
        missingSkills.length > 4 ? '...' : ''
      }. Be prepared to address these during interviews.`
    );
  }
  if (job.eligibilityStatus === 'not_eligible') {
    warnings.push('CAUTION: Job listing contains geographic or citizenship restrictions.');
  }

  // 5. Generate Tailored Cover Letter
  const coverLetter = await generator.generateCoverLetter({
    job,
    candidate,
    matchedSkills,
    missingSkills,
    alignmentScore,
  });

  return {
    alignmentScore,
    matchedSkills,
    partialSkills,
    missingSkills,
    skillAlignments,
    detectedJobKeywords: jobMentionedSkills,
    candidateEvidence,
    warnings,
    coverLetter,
  };
}
