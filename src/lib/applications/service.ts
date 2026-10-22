import { eq, desc, sql } from 'drizzle-orm';
import { getDb } from '../db/index.ts';
import { applications, jobs, applicationEvents } from '../db/schema.ts';
import {
  type ApplicationStatus,
  type ApplicationWithJob,
  type ApplicationEventRecord,
  type SaveJobInput,
  type UpdateApplicationInput,
  isValidApplicationStatus,
} from './types.ts';

/**
 * Retrieves all tracked job applications, optionally filtered by status.
 * Left-joins the underlying job record for complete context.
 */
export async function getApplications(statusFilter?: ApplicationStatus): Promise<ApplicationWithJob[]> {
  try {
    const db = getDb();
    const query = db
      .select({
        id: applications.id,
        jobId: applications.jobId,
        candidateProfileId: applications.candidateProfileId,
        company: applications.company,
        role: applications.role,
        status: applications.status,
        appliedAt: applications.appliedAt,
        reviewedAt: applications.reviewedAt,
        materialsGeneratedAt: applications.materialsGeneratedAt,
        materialsApprovedAt: applications.materialsApprovedAt,
        exportedAt: applications.exportedAt,
        deadline: applications.deadline,
        notes: applications.notes,
        contactName: applications.contactName,
        contactEmail: applications.contactEmail,
        salaryOffered: applications.salaryOffered,
        followUpDate: applications.followUpDate,
        resumeRef: applications.resumeRef,
        coverLetterRef: applications.coverLetterRef,
        generatedCoverLetter: applications.generatedCoverLetter,
        userEditedCoverLetter: applications.userEditedCoverLetter,
        generatedResumeAlignment: applications.generatedResumeAlignment,
        generatedKeywords: applications.generatedKeywords,
        missingSkills: applications.missingSkills,
        portalUrl: applications.portalUrl,
        requiresHumanReview: applications.requiresHumanReview,
        createdAt: applications.createdAt,
        updatedAt: applications.updatedAt,
        job: {
          id: jobs.id,
          title: jobs.title,
          company: jobs.company,
          location: jobs.location,
          isRemote: jobs.isRemote,
          jobType: jobs.jobType,
          canonicalUrl: jobs.canonicalUrl,
          url: jobs.url,
          eligibilityStatus: jobs.eligibilityStatus,
          publishedAt: jobs.publishedAt,
          salarySnippet: jobs.salarySnippet,
        },
      })
      .from(applications)
      .leftJoin(jobs, eq(applications.jobId, jobs.id))
      .orderBy(desc(applications.updatedAt));

    const rows = await (statusFilter
      ? query.where(eq(applications.status, statusFilter))
      : query);

    return rows.map((r) => ({
      ...r,
      status: r.status as ApplicationStatus,
      job: r.job && r.job.id ? r.job : null,
    }));
  } catch (err) {
    console.warn('Failed to retrieve applications from database:', err instanceof Error ? err.message : String(err));
    return [];
  }
}

/**
 * Retrieves a dictionary of jobId -> Application record for fast O(1) status lookup.
 */
export async function getTrackedApplicationsMap(): Promise<Record<number, ApplicationWithJob>> {
  const list = await getApplications();
  const map: Record<number, ApplicationWithJob> = {};
  for (const app of list) {
    if (app.jobId) {
      map[app.jobId] = app;
    }
  }
  return map;
}

/**
 * Retrieves a single application by its associated jobId.
 */
export async function getApplicationByJobId(jobId: number): Promise<ApplicationWithJob | null> {
  try {
    const db = getDb();
    const rows = await db
      .select({
        id: applications.id,
        jobId: applications.jobId,
        candidateProfileId: applications.candidateProfileId,
        company: applications.company,
        role: applications.role,
        status: applications.status,
        appliedAt: applications.appliedAt,
        reviewedAt: applications.reviewedAt,
        materialsGeneratedAt: applications.materialsGeneratedAt,
        materialsApprovedAt: applications.materialsApprovedAt,
        exportedAt: applications.exportedAt,
        deadline: applications.deadline,
        notes: applications.notes,
        contactName: applications.contactName,
        contactEmail: applications.contactEmail,
        salaryOffered: applications.salaryOffered,
        followUpDate: applications.followUpDate,
        resumeRef: applications.resumeRef,
        coverLetterRef: applications.coverLetterRef,
        generatedCoverLetter: applications.generatedCoverLetter,
        userEditedCoverLetter: applications.userEditedCoverLetter,
        generatedResumeAlignment: applications.generatedResumeAlignment,
        generatedKeywords: applications.generatedKeywords,
        missingSkills: applications.missingSkills,
        portalUrl: applications.portalUrl,
        requiresHumanReview: applications.requiresHumanReview,
        createdAt: applications.createdAt,
        updatedAt: applications.updatedAt,
        job: {
          id: jobs.id,
          title: jobs.title,
          company: jobs.company,
          location: jobs.location,
          isRemote: jobs.isRemote,
          jobType: jobs.jobType,
          canonicalUrl: jobs.canonicalUrl,
          url: jobs.url,
          eligibilityStatus: jobs.eligibilityStatus,
          publishedAt: jobs.publishedAt,
          salarySnippet: jobs.salarySnippet,
        },
      })
      .from(applications)
      .leftJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.jobId, jobId))
      .limit(1);

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      ...r,
      status: r.status as ApplicationStatus,
      job: r.job && r.job.id ? r.job : null,
    };
  } catch (err) {
    console.warn(`Failed to retrieve application for jobId ${jobId}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * Retrieves a single application by its primary key ID.
 */
export async function getApplicationById(id: number): Promise<ApplicationWithJob | null> {
  try {
    const db = getDb();
    const rows = await db
      .select({
        id: applications.id,
        jobId: applications.jobId,
        candidateProfileId: applications.candidateProfileId,
        company: applications.company,
        role: applications.role,
        status: applications.status,
        appliedAt: applications.appliedAt,
        reviewedAt: applications.reviewedAt,
        materialsGeneratedAt: applications.materialsGeneratedAt,
        materialsApprovedAt: applications.materialsApprovedAt,
        exportedAt: applications.exportedAt,
        deadline: applications.deadline,
        notes: applications.notes,
        contactName: applications.contactName,
        contactEmail: applications.contactEmail,
        salaryOffered: applications.salaryOffered,
        followUpDate: applications.followUpDate,
        resumeRef: applications.resumeRef,
        coverLetterRef: applications.coverLetterRef,
        generatedCoverLetter: applications.generatedCoverLetter,
        userEditedCoverLetter: applications.userEditedCoverLetter,
        generatedResumeAlignment: applications.generatedResumeAlignment,
        generatedKeywords: applications.generatedKeywords,
        missingSkills: applications.missingSkills,
        portalUrl: applications.portalUrl,
        requiresHumanReview: applications.requiresHumanReview,
        createdAt: applications.createdAt,
        updatedAt: applications.updatedAt,
        job: {
          id: jobs.id,
          title: jobs.title,
          company: jobs.company,
          location: jobs.location,
          isRemote: jobs.isRemote,
          jobType: jobs.jobType,
          canonicalUrl: jobs.canonicalUrl,
          url: jobs.url,
          eligibilityStatus: jobs.eligibilityStatus,
          publishedAt: jobs.publishedAt,
          salarySnippet: jobs.salarySnippet,
        },
      })
      .from(applications)
      .leftJoin(jobs, eq(applications.jobId, jobs.id))
      .where(eq(applications.id, id))
      .limit(1);

    if (rows.length === 0) return null;
    const r = rows[0];
    return {
      ...r,
      status: r.status as ApplicationStatus,
      job: r.job && r.job.id ? r.job : null,
    };
  } catch (err) {
    console.warn(`Failed to retrieve application for id ${id}:`, err instanceof Error ? err.message : String(err));
    return null;
  }
}

/**
 * Saves a job to the human-in-the-loop tracking pipeline.
 * Ensures the target job exists and upserts cleanly without duplicate records.
 */
export async function saveJob(input: SaveJobInput): Promise<ApplicationWithJob> {
  const db = getDb();

  // 1. Verify job existence
  const jobRows = await db
    .select()
    .from(jobs)
    .where(eq(jobs.id, input.jobId))
    .limit(1);

  if (jobRows.length === 0) {
    throw new Error(`Cannot track job: Job with ID ${input.jobId} not found`);
  }

  const job = jobRows[0];

  // 2. Check if already tracked
  const existing = await getApplicationByJobId(input.jobId);
  if (existing) {
    // If already exists, update notes if provided and return
    if (input.notes !== undefined) {
      return await updateApplication(existing.id, { notes: input.notes });
    }
    return existing;
  }

  // 3. Insert new application record
  const inserted = await db
    .insert(applications)
    .values({
      jobId: job.id,
      company: job.company,
      role: job.title,
      status: 'saved',
      portalUrl: job.canonicalUrl,
      notes: input.notes ?? null,
      requiresHumanReview: true,
    })
    .returning();

  const row = inserted[0];

  try {
    await db.insert(applicationEvents).values({
      applicationId: row.id,
      eventType: 'status_change',
      fromStatus: null,
      toStatus: 'saved',
      notes: input.notes ? `Application saved: ${input.notes}` : 'Application saved to tracking pipeline.',
    });
  } catch (eventErr) {
    console.warn('Failed to record initial application event in saveJob:', eventErr);
  }

  return {
    ...row,
    status: row.status as ApplicationStatus,
    job: {
      id: job.id,
      title: job.title,
      company: job.company,
      location: job.location,
      isRemote: job.isRemote,
      jobType: job.jobType,
      canonicalUrl: job.canonicalUrl,
      url: job.url,
      eligibilityStatus: job.eligibilityStatus,
      publishedAt: job.publishedAt,
      salarySnippet: job.salarySnippet,
    },
  };
}

/**
 * Updates an application's lifecycle status, notes, dates, or tailored materials.
 * Rejects invalid statuses and automatically records reviewedAt / appliedAt / materialsApprovedAt timestamps.
 */
export async function updateApplication(
  id: number,
  updates: UpdateApplicationInput
): Promise<ApplicationWithJob> {
  const db = getDb();

  // Validate status if provided
  if (updates.status !== undefined && !isValidApplicationStatus(updates.status)) {
    throw new Error(
      `Invalid application status: '${updates.status}'. Must be one of: saved, reviewed, materials_ready, applied, interviewing, rejected, offered`
    );
  }

  // Fetch current record
  const currentRows = await db
    .select()
    .from(applications)
    .where(eq(applications.id, id))
    .limit(1);

  if (currentRows.length === 0) {
    throw new Error(`Application with ID ${id} not found`);
  }

  const current = currentRows[0];

  // Handle timestamp updates based on status transitions
  let appliedAt = current.appliedAt;
  let reviewedAt = current.reviewedAt;
  let materialsApprovedAt = current.materialsApprovedAt;

  if (updates.appliedAt !== undefined) {
    appliedAt = updates.appliedAt ? new Date(updates.appliedAt) : null;
  } else if (updates.status === 'applied' && !appliedAt) {
    appliedAt = new Date();
  }

  if (updates.reviewedAt !== undefined) {
    reviewedAt = updates.reviewedAt ? new Date(updates.reviewedAt) : null;
  } else if (updates.status === 'reviewed' && !reviewedAt) {
    reviewedAt = new Date();
  }

  if (updates.materialsApprovedAt !== undefined) {
    materialsApprovedAt = updates.materialsApprovedAt ? new Date(updates.materialsApprovedAt) : null;
  } else if (updates.status === 'materials_ready' && !materialsApprovedAt) {
    materialsApprovedAt = new Date();
  }

  let followUpDate = current.followUpDate;
  if (updates.followUpDate !== undefined) {
    followUpDate = updates.followUpDate ? new Date(updates.followUpDate) : null;
  }

  let deadline = current.deadline;
  if (updates.deadline !== undefined) {
    deadline = updates.deadline ? new Date(updates.deadline) : null;
  }

  const updatedRows = await db
    .update(applications)
    .set({
      status: updates.status ?? current.status,
      notes: updates.notes !== undefined ? updates.notes : current.notes,
      candidateProfileId:
        updates.candidateProfileId !== undefined ? updates.candidateProfileId : current.candidateProfileId,
      contactName: updates.contactName !== undefined ? updates.contactName : current.contactName,
      contactEmail: updates.contactEmail !== undefined ? updates.contactEmail : current.contactEmail,
      salaryOffered: updates.salaryOffered !== undefined ? updates.salaryOffered : current.salaryOffered,
      followUpDate,
      deadline,
      appliedAt,
      reviewedAt,
      materialsApprovedAt,
      materialsGeneratedAt:
        updates.materialsGeneratedAt !== undefined
          ? updates.materialsGeneratedAt ? new Date(updates.materialsGeneratedAt) : null
          : current.materialsGeneratedAt,
      exportedAt:
        updates.exportedAt !== undefined
          ? updates.exportedAt ? new Date(updates.exportedAt) : null
          : current.exportedAt,
      resumeRef: updates.resumeRef !== undefined ? updates.resumeRef : current.resumeRef,
      coverLetterRef: updates.coverLetterRef !== undefined ? updates.coverLetterRef : current.coverLetterRef,
      generatedCoverLetter:
        updates.generatedCoverLetter !== undefined ? updates.generatedCoverLetter : current.generatedCoverLetter,
      userEditedCoverLetter:
        updates.userEditedCoverLetter !== undefined ? updates.userEditedCoverLetter : current.userEditedCoverLetter,
      generatedResumeAlignment:
        updates.generatedResumeAlignment !== undefined
          ? updates.generatedResumeAlignment
          : current.generatedResumeAlignment,
      generatedKeywords:
        updates.generatedKeywords !== undefined ? updates.generatedKeywords : current.generatedKeywords,
      missingSkills: updates.missingSkills !== undefined ? updates.missingSkills : current.missingSkills,
      portalUrl: updates.portalUrl !== undefined ? updates.portalUrl : current.portalUrl,
      updatedAt: sql`now()`,
    })
    .where(eq(applications.id, id))
    .returning();

  const row = updatedRows[0];

  // Log application event if meaningful transition occurred
  try {
    if (updates.status && updates.status !== current.status) {
      await db.insert(applicationEvents).values({
        applicationId: id,
        eventType: 'status_change',
        fromStatus: current.status as ApplicationStatus,
        toStatus: updates.status,
        notes: updates.notes ?? `Status moved from ${current.status} to ${updates.status}`,
      });
    } else if (updates.followUpDate !== undefined && String(updates.followUpDate) !== String(current.followUpDate)) {
      await db.insert(applicationEvents).values({
        applicationId: id,
        eventType: updates.followUpDate ? 'follow_up_set' : 'follow_up_cleared',
        fromStatus: current.status as ApplicationStatus,
        toStatus: current.status as ApplicationStatus,
        notes: updates.followUpDate
          ? `Follow-up scheduled for ${new Date(updates.followUpDate).toLocaleDateString()}`
          : 'Follow-up date cleared',
      });
    } else if (updates.materialsApprovedAt && !current.materialsApprovedAt) {
      await db.insert(applicationEvents).values({
        applicationId: id,
        eventType: 'materials_approved',
        fromStatus: current.status as ApplicationStatus,
        toStatus: (updates.status as ApplicationStatus) ?? current.status,
        notes: 'Tailored application materials reviewed and approved.',
      });
    } else if (updates.notes !== undefined && updates.notes !== current.notes) {
      await db.insert(applicationEvents).values({
        applicationId: id,
        eventType: 'note_updated',
        fromStatus: current.status as ApplicationStatus,
        toStatus: current.status as ApplicationStatus,
        notes: updates.notes,
      });
    }
  } catch (eventErr) {
    console.warn(`Failed to log event for application ${id}:`, eventErr);
  }

  // Re-fetch complete application with job details
  const complete = await getApplicationById(id);
  if (complete) return complete;

  return {
    ...row,
    status: row.status as ApplicationStatus,
    job: null,
  };
}

/**
 * Retrieves the event timeline for an application.
 */
export async function getApplicationEvents(applicationId: number): Promise<ApplicationEventRecord[]> {
  try {
    const db = getDb();
    const rows = await db
      .select()
      .from(applicationEvents)
      .where(eq(applicationEvents.applicationId, applicationId))
      .orderBy(desc(applicationEvents.createdAt));

    return rows.map((r) => ({
      id: r.id,
      applicationId: r.applicationId,
      eventType: r.eventType,
      fromStatus: (r.fromStatus as ApplicationStatus) || null,
      toStatus: (r.toStatus as ApplicationStatus) || null,
      notes: r.notes,
      createdAt: new Date(r.createdAt),
    }));
  } catch (err) {
    console.warn(`Failed to retrieve events for application ${applicationId}:`, err);
    return [];
  }
}

/**
 * Creates a standalone application event (e.g. note, interview booked).
 */
export async function createApplicationEvent(
  applicationId: number,
  event: {
    eventType: string;
    fromStatus?: ApplicationStatus | null;
    toStatus?: ApplicationStatus | null;
    notes?: string;
  }
): Promise<ApplicationEventRecord | null> {
  try {
    const db = getDb();
    const inserted = await db
      .insert(applicationEvents)
      .values({
        applicationId,
        eventType: event.eventType,
        fromStatus: event.fromStatus ?? null,
        toStatus: event.toStatus ?? null,
        notes: event.notes ?? null,
      })
      .returning();

    const r = inserted[0];
    return {
      id: r.id,
      applicationId: r.applicationId,
      eventType: r.eventType,
      fromStatus: (r.fromStatus as ApplicationStatus) || null,
      toStatus: (r.toStatus as ApplicationStatus) || null,
      notes: r.notes,
      createdAt: new Date(r.createdAt),
    };
  } catch (err) {
    console.warn('Failed to create application event:', err);
    return null;
  }
}

/**
 * Removes an application tracking entry.
 */
export async function deleteApplication(id: number): Promise<boolean> {
  const db = getDb();
  const deleted = await db
    .delete(applications)
    .where(eq(applications.id, id))
    .returning();

  return deleted.length > 0;
}
