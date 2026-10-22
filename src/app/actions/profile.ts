'use server';

import { revalidatePath } from 'next/cache';
import {
  getCandidateProfile,
  updateCandidateProfile,
} from '@/lib/profile/service';
import {
  type CandidateProfileData,
  DEFAULT_CANDIDATE_PROFILE,
} from '@/lib/profile/types';

export interface ActionResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export async function getCandidateProfileAction(): Promise<ActionResponse<CandidateProfileData>> {
  try {
    const profile = await getCandidateProfile();
    return { success: true, data: profile };
  } catch (err) {
    console.error('getCandidateProfileAction error:', err);
    return { success: true, data: { ...DEFAULT_CANDIDATE_PROFILE } };
  }
}

export async function updateCandidateProfileAction(
  updates: Partial<CandidateProfileData>
): Promise<ActionResponse<CandidateProfileData>> {
  try {
    // Sanitize & validate
    if (updates.experienceYears !== undefined && updates.experienceYears < 0) {
      return { success: false, error: 'Experience years cannot be negative' };
    }

    if (
      updates.remotePreference !== undefined &&
      !['remote_only', 'hybrid', 'any'].includes(updates.remotePreference)
    ) {
      return { success: false, error: 'Invalid remote preference selected' };
    }

    const updated = await updateCandidateProfile(updates);
    revalidatePath('/');
    return { success: true, data: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update candidate profile';
    return { success: false, error: message };
  }
}
