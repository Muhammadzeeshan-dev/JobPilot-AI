export type FitGrade = 'strong_match' | 'good_match' | 'moderate_match' | 'low_match';

export type PakistanPriorityTier = 1 | 2 | 3 | 4 | 5;

export interface FitReason {
  type: 'match' | 'partial' | 'unknown' | 'mismatch';
  category: 'skill' | 'role' | 'remote' | 'eligibility' | 'experience' | 'education';
  message: string;
}

export interface FitEvaluationResult {
  overallScore: number; // 0 to 100
  grade: FitGrade;
  skillScore: number;
  roleScore: number;
  remoteScore: number;
  eligibilityScore: number;
  matchedSkills: string[];
  partialSkills: string[];
  missingSkills: string[];
  reasons: FitReason[];
  warnings: string[];
  pakistanTier?: PakistanPriorityTier;
}

export interface JobForFitEvaluation {
  id?: number;
  title: string;
  normalizedTitle?: string;
  company: string;
  location?: string | null;
  isRemote: boolean;
  jobType?: string | null;
  description?: string | null;
  eligibilityStatus: 'confirmed' | 'likely' | 'unknown' | 'not_eligible';
}
