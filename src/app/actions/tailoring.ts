'use server';

import { revalidatePath } from 'next/cache';
import { getJobDetailsById } from '@/lib/db/jobs-query';
import { getCandidateProfile } from '@/lib/profile/service';
import {
  saveJob,
  updateApplication,
  getApplicationByJobId,
} from '@/lib/applications/service';
import { generateTailoredMaterials } from '@/lib/tailoring/engine';
import type { TailoredMaterialsResult, JobForTailoring } from '@/lib/tailoring/types';
import type { CandidateProfileData } from '@/lib/profile/types';
import type { ApplicationWithJob } from '@/lib/applications/types';

export interface ActionResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface GenerateMaterialsResponse {
  materials: TailoredMaterialsResult;
  job: JobForTailoring;
  candidate: CandidateProfileData;
  application: ApplicationWithJob;
}

/**
 * Server action to generate tailored application materials for a selected job.
 * Combines complete job requirements with the approved candidate profile.
 */
export async function generateTailoredMaterialsAction(
  jobId: number
): Promise<ActionResponse<GenerateMaterialsResponse>> {
  try {
    if (!jobId || typeof jobId !== 'number' || jobId <= 0) {
      return { success: false, error: 'Invalid Job ID provided' };
    }

    // 1. Fetch complete job details (with full description)
    const job = await getJobDetailsById(jobId);
    if (!job) {
      return { success: false, error: `Job with ID ${jobId} not found` };
    }

    // 2. Fetch approved candidate profile
    const candidate = await getCandidateProfile();

    // 3. Generate tailored materials deterministically
    const jobForTailoring: JobForTailoring = {
      id: job.id,
      title: job.title,
      company: job.company,
      description: job.description,
      location: job.location,
      isRemote: job.isRemote,
      jobType: job.jobType,
      eligibilityStatus: job.eligibilityStatus,
      sourceName: job.sourceName,
      url: job.url,
    };

    const materials = await generateTailoredMaterials(jobForTailoring, candidate);

    // 4. Upsert application tracking record
    let app = await getApplicationByJobId(job.id);
    if (!app) {
      app = await saveJob({ jobId: job.id });
    }

    // 5. Store generated draft in tracking record
    const updatedApp = await updateApplication(app.id, {
      candidateProfileId: candidate.id ?? null,
      generatedCoverLetter: materials.coverLetter,
      generatedResumeAlignment: JSON.stringify(materials.skillAlignments),
      generatedKeywords: JSON.stringify(materials.detectedJobKeywords),
      missingSkills: JSON.stringify(materials.missingSkills),
      materialsGeneratedAt: new Date(),
    });

    return {
      success: true,
      data: {
        materials,
        job: jobForTailoring,
        candidate,
        application: updatedApp,
      },
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate tailored materials';
    console.error('generateTailoredMaterialsAction error:', err);
    return { success: false, error: message };
  }
}

/**
 * Server action for human approval of tailored application materials.
 * Sets user-edited content, promotes status to 'materials_ready', and records approval timestamp.
 */
export async function approveTailoredMaterialsAction(input: {
  applicationId: number;
  userEditedCoverLetter: string;
  notes?: string;
}): Promise<ActionResponse<ApplicationWithJob>> {
  try {
    if (!input.applicationId || typeof input.applicationId !== 'number') {
      return { success: false, error: 'Invalid application ID provided' };
    }

    const updated = await updateApplication(input.applicationId, {
      userEditedCoverLetter: input.userEditedCoverLetter,
      notes: input.notes,
      status: 'materials_ready',
      materialsApprovedAt: new Date(),
    });

    revalidatePath('/');
    return { success: true, data: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to approve tailored materials';
    return { success: false, error: message };
  }
}

/**
 * Server action to record that tailored materials were exported by the user.
 */
export async function recordMaterialsExportAction(
  applicationId: number
): Promise<ActionResponse<{ exported: boolean }>> {
  try {
    if (!applicationId || typeof applicationId !== 'number') {
      return { success: false, error: 'Invalid application ID provided' };
    }

    await updateApplication(applicationId, {
      exportedAt: new Date(),
    });

    return { success: true, data: { exported: true } };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to record material export';
    return { success: false, error: message };
  }
}
