export type ApplicationStatus =
  | 'saved'
  | 'reviewed'
  | 'materials_ready'
  | 'applied'
  | 'interviewing'
  | 'rejected'
  | 'offered';

export const VALID_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'saved',
  'reviewed',
  'materials_ready',
  'applied',
  'interviewing',
  'rejected',
  'offered',
] as const;

export function isValidApplicationStatus(status: unknown): status is ApplicationStatus {
  return typeof status === 'string' && VALID_APPLICATION_STATUSES.includes(status as ApplicationStatus);
}

export interface ApplicationWithJob {
  id: number;
  jobId: number | null;
  candidateProfileId?: number | null;
  company: string;
  role: string;
  status: ApplicationStatus;
  appliedAt: Date | null;
  reviewedAt: Date | null;
  materialsGeneratedAt?: Date | null;
  materialsApprovedAt?: Date | null;
  exportedAt?: Date | null;
  deadline: Date | null;
  notes: string | null;
  resumeRef: string | null;
  coverLetterRef: string | null;
  generatedCoverLetter?: string | null;
  userEditedCoverLetter?: string | null;
  generatedResumeAlignment?: string | null;
  generatedKeywords?: string | null;
  missingSkills?: string | null;
  portalUrl: string | null;
  requiresHumanReview: boolean;
  contactName?: string | null;
  contactEmail?: string | null;
  salaryOffered?: string | null;
  followUpDate?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  job?: {
    id: number;
    title: string;
    company: string;
    location: string | null;
    isRemote: boolean;
    jobType: string | null;
    canonicalUrl: string;
    url: string;
    eligibilityStatus: string;
    publishedAt: Date | null;
    salarySnippet: string | null;
  } | null;
}

export interface SaveJobInput {
  jobId: number;
  notes?: string;
}

export interface UpdateApplicationInput {
  id?: number;
  candidateProfileId?: number | null;
  status?: ApplicationStatus;
  notes?: string;
  appliedAt?: string | Date | null;
  reviewedAt?: string | Date | null;
  materialsGeneratedAt?: string | Date | null;
  materialsApprovedAt?: string | Date | null;
  exportedAt?: string | Date | null;
  deadline?: string | Date | null;
  followUpDate?: string | Date | null;
  contactName?: string | null;
  contactEmail?: string | null;
  salaryOffered?: string | null;
  resumeRef?: string;
  coverLetterRef?: string;
  generatedCoverLetter?: string | null;
  userEditedCoverLetter?: string | null;
  generatedResumeAlignment?: string | null;
  generatedKeywords?: string | null;
  missingSkills?: string | null;
  portalUrl?: string;
}

export interface ApplicationEventRecord {
  id: number;
  applicationId: number;
  eventType: string;
  fromStatus: ApplicationStatus | null;
  toStatus: ApplicationStatus | null;
  notes: string | null;
  createdAt: Date;
}
