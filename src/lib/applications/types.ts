export type ApplicationStatus =
  | 'saved'
  | 'reviewed'
  | 'applied'
  | 'interviewing'
  | 'rejected'
  | 'offered';

export const VALID_APPLICATION_STATUSES: readonly ApplicationStatus[] = [
  'saved',
  'reviewed',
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
  company: string;
  role: string;
  status: ApplicationStatus;
  appliedAt: Date | null;
  reviewedAt: Date | null;
  deadline: Date | null;
  notes: string | null;
  resumeRef: string | null;
  coverLetterRef: string | null;
  portalUrl: string | null;
  requiresHumanReview: boolean;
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
  status?: ApplicationStatus;
  notes?: string;
  appliedAt?: string | Date | null;
  reviewedAt?: string | Date | null;
  resumeRef?: string;
  coverLetterRef?: string;
  portalUrl?: string;
}
