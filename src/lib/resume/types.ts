export type ExtractionConfidence = 'confirmed' | 'needs_review' | 'low';

export interface ExtractedCandidateProfile {
  fullName?: string;
  email?: string;
  phone?: string;
  headline?: string;
  skills: string[];
  education?: string;
  experienceYears?: number;
  experienceSummary?: string;
  preferredRoles: string[];
  preferredLocations: string[];
  remotePreference: 'remote_only' | 'hybrid' | 'any';
  workAuthorization?: string;
  rawTextExcerpt: string;
  fileName: string;
  fileSizeBytes: number;
  confidence: {
    name: ExtractionConfidence;
    email: ExtractionConfidence;
    skills: ExtractionConfidence;
    experience: ExtractionConfidence;
    education: ExtractionConfidence;
    roles: ExtractionConfidence;
  };
}

export interface ParseResumeOptions {
  fileName: string;
  fileBuffer: Buffer | Uint8Array;
  mimeType?: string;
}
