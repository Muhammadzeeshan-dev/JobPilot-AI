'use server';

import { revalidatePath } from 'next/cache';
import {
  extractTextFromResume,
  sanitizeResumeFileName,
  MAX_RESUME_SIZE_BYTES,
} from '@/lib/resume/parser';
import { extractCandidateProfileFromText } from '@/lib/resume/extractor';
import type { ExtractedCandidateProfile } from '@/lib/resume/types';
import { updateCandidateProfile } from '@/lib/profile/service';
import type { CandidateProfileData } from '@/lib/profile/types';

export interface ActionResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Server action to parse an uploaded resume (PDF, DOCX, TXT).
 * Strictly in-memory: files are never written to disk or public directories.
 * Returns extracted candidate data with confidence levels for human review.
 */
export async function parseResumeAction(
  formData: FormData
): Promise<ActionResponse<ExtractedCandidateProfile>> {
  try {
    const file = formData.get('resume') as File | null;

    if (!file) {
      return { success: false, error: 'No resume file uploaded.' };
    }

    if (file.size > MAX_RESUME_SIZE_BYTES) {
      return {
        success: false,
        error: `File size exceeds the 5MB limit (received ${(file.size / (1024 * 1024)).toFixed(2)} MB).`,
      };
    }

    if (file.size === 0) {
      return { success: false, error: 'Uploaded file is empty (0 bytes).' };
    }

    const safeFileName = sanitizeResumeFileName(file.name || 'resume.pdf');
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 1. Extract plain text in memory
    const { text, sizeBytes } = await extractTextFromResume(buffer, safeFileName);

    if (!text || text.length < 20) {
      return {
        success: false,
        error: 'Unable to extract readable text from document. Ensure file is not scanned/rasterized or password protected.',
      };
    }

    // 2. Extract candidate profile attributes
    const extracted = extractCandidateProfileFromText(text, safeFileName, sizeBytes);

    return {
      success: true,
      data: extracted,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to parse resume document';
    console.error('parseResumeAction error:', err);
    return { success: false, error: message };
  }
}

/**
 * Server action to persist approved candidate profile data.
 * Triggered ONLY upon explicit human confirmation in the review dialog.
 */
export async function approveAndApplyResumeAction(
  approved: Partial<CandidateProfileData>
): Promise<ActionResponse<CandidateProfileData>> {
  try {
    const updated = await updateCandidateProfile(approved);
    revalidatePath('/');
    return { success: true, data: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save approved candidate profile';
    return { success: false, error: message };
  }
}
