import type { CandidateProfileData } from '../profile/types.ts';
import type {
  JobForTailoring,
  TailoredMaterialsResult,
  SkillAlignmentItem,
  CoverLetterGenerator,
} from './types.ts';
import { defaultCoverLetterGenerator } from './cover-letter.ts';
import {
  extractSkillsFromText,
  SKILL_CLUSTERS,
  CANONICAL_SKILLS,
  normalizeToCanonicalSkill,
} from '../matching/keywords.ts';

// Backward compatibility exports
export const extractJobSkills = extractSkillsFromText;
export const RECOGNIZED_TECH_KEYWORDS = CANONICAL_SKILLS;
export { SKILL_CLUSTERS };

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
  const jobMentionedSkills = extractSkillsFromText(combinedJobText);

  const candidateSkillsLower = new Map<string, string>();
  for (const s of candidate.skills) {
    if (!s || typeof s !== 'string') continue;
    candidateSkillsLower.set(s.toLowerCase(), s);
    const canonical = normalizeToCanonicalSkill(s);
    if (!candidateSkillsLower.has(canonical.toLowerCase())) {
      candidateSkillsLower.set(canonical.toLowerCase(), s);
    }
    // Handle combined skill entry like "HTML/CSS"
    if (s.toLowerCase() === 'html/css') {
      if (!candidateSkillsLower.has('html')) candidateSkillsLower.set('html', 'HTML');
      if (!candidateSkillsLower.has('css')) candidateSkillsLower.set('css', 'CSS');
    }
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
