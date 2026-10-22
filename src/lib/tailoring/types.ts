import type { CandidateProfileData } from '../profile/types.ts';

export interface JobForTailoring {
  id?: number;
  title: string;
  company: string;
  description?: string | null;
  location?: string | null;
  isRemote: boolean;
  jobType?: string | null;
  eligibilityStatus?: string;
  sourceName?: string;
  url?: string;
}

export type SkillAlignmentStatus = 'match' | 'partial' | 'missing';

export interface SkillAlignmentItem {
  skill: string;
  status: SkillAlignmentStatus;
  evidence?: string;
}

export interface CoverLetterContext {
  job: JobForTailoring;
  candidate: CandidateProfileData;
  matchedSkills: string[];
  missingSkills: string[];
  alignmentScore: number;
}

export interface CoverLetterGenerator {
  generateCoverLetter(context: CoverLetterContext): Promise<string> | string;
}

export interface TailoredMaterialsResult {
  alignmentScore: number;
  matchedSkills: string[];
  partialSkills: string[];
  missingSkills: string[];
  skillAlignments: SkillAlignmentItem[];
  detectedJobKeywords: string[];
  candidateEvidence: string[];
  warnings: string[];
  coverLetter: string;
}
