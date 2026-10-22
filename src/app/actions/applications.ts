'use server';

import { revalidatePath } from 'next/cache';
import {
  saveJob,
  updateApplication,
  deleteApplication,
  getApplications,
  getApplicationByJobId,
  getApplicationById,
  getApplicationEvents,
  createApplicationEvent,
} from '@/lib/applications/service';
import {
  type ApplicationStatus,
  type ApplicationWithJob,
  type ApplicationEventRecord,
  type UpdateApplicationInput,
  isValidApplicationStatus,
} from '@/lib/applications/types';

export interface ActionResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  alreadyExists?: boolean;
}

export async function saveJobAction(
  jobId: number,
  notes?: string
): Promise<ActionResponse<ApplicationWithJob>> {
  try {
    if (!jobId || typeof jobId !== 'number' || jobId <= 0) {
      return { success: false, error: 'Invalid Job ID provided' };
    }

    const existing = await getApplicationByJobId(jobId);
    if (existing) {
      return { success: true, data: existing, alreadyExists: true };
    }

    const application = await saveJob({ jobId, notes });
    revalidatePath('/');
    return { success: true, data: application, alreadyExists: false };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to save job';
    return { success: false, error: message };
  }
}

export async function updateApplicationAction(
  input: UpdateApplicationInput
): Promise<ActionResponse<ApplicationWithJob>> {
  try {
    if (!input.id || typeof input.id !== 'number' || input.id <= 0) {
      return { success: false, error: 'Invalid Application ID provided' };
    }

    if (input.status !== undefined && !isValidApplicationStatus(input.status)) {
      return { success: false, error: `Invalid status: ${input.status}` };
    }

    const updated = await updateApplication(input.id, input);
    revalidatePath('/');
    return { success: true, data: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to update application';
    return { success: false, error: message };
  }
}

export async function deleteApplicationAction(
  id: number
): Promise<ActionResponse<{ deleted: boolean }>> {
  try {
    if (!id || typeof id !== 'number' || id <= 0) {
      return { success: false, error: 'Invalid Application ID provided' };
    }

    const deleted = await deleteApplication(id);
    revalidatePath('/');
    return { success: true, data: { deleted } };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to delete application';
    return { success: false, error: message };
  }
}

export async function getApplicationsAction(
  statusFilter?: ApplicationStatus
): Promise<ActionResponse<ApplicationWithJob[]>> {
  try {
    const list = await getApplications(statusFilter);
    return { success: true, data: list };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to retrieve applications';
    return { success: false, error: message };
  }
}

export async function getApplicationForJobAction(
  jobId: number
): Promise<ActionResponse<ApplicationWithJob | null>> {
  try {
    const app = await getApplicationByJobId(jobId);
    return { success: true, data: app };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to retrieve application for job';
    return { success: false, error: message };
  }
}

export async function getApplicationEventsAction(
  applicationId: number
): Promise<ActionResponse<ApplicationEventRecord[]>> {
  try {
    if (!applicationId || typeof applicationId !== 'number' || applicationId <= 0) {
      return { success: false, error: 'Invalid Application ID provided' };
    }

    const events = await getApplicationEvents(applicationId);
    return { success: true, data: events };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to retrieve application events';
    return { success: false, error: message };
  }
}

export async function addApplicationNoteAction(
  applicationId: number,
  notes: string
): Promise<ActionResponse<ApplicationWithJob>> {
  try {
    if (!applicationId || typeof applicationId !== 'number' || applicationId <= 0) {
      return { success: false, error: 'Invalid Application ID provided' };
    }

    const updated = await updateApplication(applicationId, { notes });
    revalidatePath('/');
    return { success: true, data: updated };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to add application note';
    return { success: false, error: message };
  }
}
