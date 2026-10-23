import type { CandidateProfileData } from '../profile/types.ts';
import type {
  JobForFitEvaluation,
  FitEvaluationResult,
  FitReason,
  FitGrade,
  PakistanPriorityTier,
} from './types.ts';
import {
  extractSkillsFromText,
  normalizeCandidateSkills,
  CANONICAL_SKILLS,
  SKILL_CLUSTERS,
} from './keywords.ts';
import {
  determinePakistanPriorityTier,
  isPakistanLocation,
} from './pakistan.ts';

export { determinePakistanPriorityTier, isPakistanLocation };

// Backward compatibility alias
export const extractMentionedSkills = extractSkillsFromText;
export const KNOWN_TECH_KEYWORDS = CANONICAL_SKILLS;

/**
 * Deterministic rule-based explainable fit evaluation engine.
 *
 * Weights:
 * - Skill Alignment: 40%
 * - Role & Seniority Match: 25%
 * - Remote / Workplace Alignment: 15%
 * - Geographic Eligibility: 20%
 *
 * Hard Veto: If eligibilityStatus is 'not_eligible', score is capped at <= 15 with explicit disqualification notice.
 */
export function calculateJobFitScore(
  job: JobForFitEvaluation,
  profile: CandidateProfileData
): FitEvaluationResult {
  const reasons: FitReason[] = [];
  const warnings: string[] = [];

  const combinedJobText = `${job.title} \n ${job.description ?? ''} \n ${job.location ?? ''}`;
  const titleLower = job.title.toLowerCase();

  // 1. SKILL ALIGNMENT (40% Weight)
  const jobMentionedSkills = extractSkillsFromText(combinedJobText);
  const normalizedCandidateSkills = normalizeCandidateSkills(profile.skills);
  const candidateSkillsSet = new Set(
    normalizedCandidateSkills.map((s) => s.toLowerCase())
  );
  // Also preserve original skill strings in lowercase for custom non-canonical skills
  for (const s of profile.skills) {
    if (s && typeof s === 'string') {
      candidateSkillsSet.add(s.trim().toLowerCase());
    }
  }

  const matchedSkills: string[] = [];
  const partialSkills: string[] = [];
  const missingSkills: string[] = [];

  if (jobMentionedSkills.length > 0) {
    for (const skill of jobMentionedSkills) {
      const skillLower = skill.toLowerCase();
      if (candidateSkillsSet.has(skillLower)) {
        matchedSkills.push(skill);
      } else {
        // Not present in candidate profile: track as missing
        missingSkills.push(skill);

        // Check semantic cluster overlap for partial/transferable skill
        for (const [, clusterMembers] of Object.entries(SKILL_CLUSTERS)) {
          if (clusterMembers.includes(skillLower)) {
            const hasClusterMatch = clusterMembers.some((m) => candidateSkillsSet.has(m));
            if (hasClusterMatch) {
              partialSkills.push(skill);
              break;
            }
          }
        }
      }
    }
  }

  let skillScore: number;
  if (jobMentionedSkills.length === 0) {
    // If job posting mentions no specific technology, mark as unknown/partial
    skillScore = 55;
    reasons.push({
      type: 'unknown',
      category: 'skill',
      message: 'Job posting did not specify explicit technical keywords.',
    });
  } else {
    const matchPoints = matchedSkills.length * 1.0 + partialSkills.length * 0.4;
    skillScore = Math.min(100, Math.round((matchPoints / jobMentionedSkills.length) * 100));

    if (matchedSkills.length > 0) {
      reasons.push({
        type: 'match',
        category: 'skill',
        message: `Matched ${matchedSkills.length} of ${jobMentionedSkills.length} required skills: ${matchedSkills.slice(0, 5).join(', ')}${matchedSkills.length > 5 ? '...' : ''}.`,
      });
    }

    if (partialSkills.length > 0) {
      reasons.push({
        type: 'partial',
        category: 'skill',
        message: `Related cluster skill experience: ${partialSkills.slice(0, 4).join(', ')}${partialSkills.length > 4 ? '...' : ''}.`,
      });
    }

    if (missingSkills.length > 0) {
      warnings.push(
        `Desirable/required technologies in listing not found in candidate profile: ${missingSkills.slice(0, 4).join(', ')}${missingSkills.length > 4 ? '...' : ''}.`
      );
    }
  }

  // 2. ROLE & SENIORITY MATCH (25% Weight)
  let roleScore = 50;
  const isSenior = /\b(senior|sr\.?|lead|principal|architect|director|head of|vp)\b/i.test(titleLower);
  const isEarlyCareer = /\b(intern|internship|junior|jr\.?|associate|entry|graduate)\b/i.test(titleLower);

  // Check role title match with preferred roles
  const matchedRole = profile.preferredRoles.find((role) => {
    const roleLower = role.toLowerCase();
    return titleLower.includes(roleLower) || roleLower.includes(titleLower);
  });

  if (matchedRole) {
    roleScore = 85;
    reasons.push({
      type: 'match',
      category: 'role',
      message: `Role title matches preferred career target: "${matchedRole}".`,
    });
  } else if (/\b(software|developer|engineer|full[-\s]?stack|frontend|web)\b/i.test(titleLower)) {
    roleScore = 70;
    reasons.push({
      type: 'partial',
      category: 'role',
      message: 'Role aligns with general software engineering domain.',
    });
  } else {
    roleScore = 30;
    reasons.push({
      type: 'mismatch',
      category: 'role',
      message: `Job title "${job.title}" does not directly match candidate preferred target roles.`,
    });
  }

  // Adjust for seniority
  if (isSenior) {
    if (profile.experienceYears < 3) {
      roleScore = Math.max(25, roleScore - 30);
      warnings.push(
        `Senior/Lead vacancy title detected. Candidate profile reflects ${profile.experienceYears} year(s) of experience.`
      );
    }
  } else if (isEarlyCareer) {
    if (profile.experienceYears <= 2) {
      roleScore = Math.min(100, roleScore + 15);
      reasons.push({
        type: 'match',
        category: 'role',
        message: 'Entry-level / internship position well aligned with candidate career stage.',
      });
    }
  }

  // 3. REMOTE / WORKPLACE ALIGNMENT (15% Weight)
  let remoteScore = 50;
  if (profile.remotePreference === 'remote_only') {
    if (job.isRemote) {
      remoteScore = 100;
      reasons.push({
        type: 'match',
        category: 'remote',
        message: '100% remote listing fully satisfies "Remote Only" preference.',
      });
    } else {
      remoteScore = 10;
      reasons.push({
        type: 'mismatch',
        category: 'remote',
        message: 'Listing indicates on-site or hybrid requirements, conflicting with "Remote Only" preference.',
      });
      warnings.push('Workplace model may require local presence.');
    }
  } else {
    remoteScore = 80;
  }

  // 4. GEOGRAPHIC ELIGIBILITY (20% Weight) & PAKISTAN PRIORITY TIER
  const pakistanTier = determinePakistanPriorityTier(job);
  let eligibilityScore = 50;

  switch (pakistanTier) {
    case 1:
      eligibilityScore = 100;
      reasons.push({
        type: 'match',
        category: 'eligibility',
        message: `Top Location Priority (Tier 1): Domestic vacancy physically located in Pakistan (${job.location ?? 'Pakistan'}).`,
      });
      break;
    case 2:
      eligibilityScore = 100;
      reasons.push({
        type: 'match',
        category: 'eligibility',
        message: 'Location Priority (Tier 2): Remote vacancy explicitly verified open to applicants in Pakistan.',
      });
      break;
    case 3:
      eligibilityScore = 85;
      reasons.push({
        type: 'match',
        category: 'eligibility',
        message: 'Location Priority (Tier 3): Global remote vacancy with international contractor or EOR indicators.',
      });
      break;
    case 4:
      eligibilityScore = 50;
      reasons.push({
        type: 'unknown',
        category: 'eligibility',
        message: 'Location Priority (Tier 4): Generic remote/unverified: employer tax and work authorization boundaries not specified.',
      });
      warnings.push('Verify exact international contracting / B2B support during application review.');
      break;
    case 5:
      eligibilityScore = 0;
      reasons.push({
        type: 'mismatch',
        category: 'eligibility',
        message: 'Hard exclusion: listing is geogated (US-only, security clearance, or residency restricted).',
      });
      warnings.push('DISQUALIFIED: Applicant does not meet mandatory location or citizenship requirements.');
      break;
  }

  // 5. CALCULATE WEIGHTED OVERALL SCORE
  let overallScore = Math.round(
    skillScore * 0.4 +
    roleScore * 0.25 +
    remoteScore * 0.15 +
    eligibilityScore * 0.2
  );

  // Hard Veto: If ineligible, cap overall score at 12
  if (job.eligibilityStatus === 'not_eligible') {
    overallScore = Math.min(12, overallScore);
  }

  // Assign grade
  let grade: FitGrade;
  if (overallScore >= 80) grade = 'strong_match';
  else if (overallScore >= 65) grade = 'good_match';
  else if (overallScore >= 45) grade = 'moderate_match';
  else grade = 'low_match';

  return {
    overallScore,
    grade,
    skillScore,
    roleScore,
    remoteScore,
    eligibilityScore,
    matchedSkills,
    partialSkills,
    missingSkills,
    reasons,
    warnings,
    pakistanTier,
  };
}

export const evaluateJobFit = calculateJobFitScore;
