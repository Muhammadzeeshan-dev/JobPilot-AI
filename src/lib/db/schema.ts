import {
  pgTable,
  serial,
  varchar,
  text,
  boolean,
  timestamp,
  integer,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

/**
 * 1. job_sources
 * Registry of external feeds and job platforms with health and polling telemetry.
 */
export const jobSources = pgTable(
  'job_sources',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 128 }).notNull(),
    slug: varchar('slug', { length: 64 }).notNull().unique(),
    baseUrl: text('base_url').notNull(),
    feedUrl: text('feed_url'),
    isActive: boolean('is_active').default(true).notNull(),
    pollIntervalMinutes: integer('poll_interval_minutes').default(360).notNull(),
    lastPolledAt: timestamp('last_polled_at', { withTimezone: true }),
    lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
    errorCount: integer('error_count').default(0).notNull(),
    lastErrorMessage: text('last_error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('job_sources_active_idx').on(table.isActive),
    index('job_sources_last_polled_idx').on(table.lastPolledAt),
  ]
);

/**
 * 2. jobs
 * Normalized job postings.
 *
 * Deduplication Architecture:
 * - Source Identity: `uniqueIndex('jobs_source_external_idx')` on (sourceId, sourceJobId).
 *   `sourceJobId` is strictly non-null (fallback to canonical URL hash if external ID missing).
 * - Cross-Source Similarity: `contentHash` has a non-unique B-tree index to enable clustering
 *   and link detection without merging distinct vacancies at the same employer.
 * - Life-Cycle Freshness: `publishedAt` is nullable (never synthesized); `lastSeenAt` and `isActive`
 *   track ongoing appearance across polling cycles.
 * - Eligibility: 4-state taxonomy (`confirmed`, `likely`, `unknown`, `not_eligible`) with
 *   confidence score (0-100), reasons, and evidence payloads.
 */
export const jobs = pgTable(
  'jobs',
  {
    id: serial('id').primaryKey(),
    sourceId: integer('source_id').references(() => jobSources.id, { onDelete: 'set null' }),
    sourceJobId: varchar('source_job_id', { length: 256 }).notNull(),
    title: text('title').notNull(),
    normalizedTitle: text('normalized_title').notNull(),
    company: text('company').notNull(),
    normalizedCompany: text('normalized_company').notNull(),
    location: text('location'),
    isRemote: boolean('is_remote').default(true).notNull(),
    eligibilityStatus: varchar('eligibility_status', { length: 32 }).default('unknown').notNull(),
    eligibilityConfidence: integer('eligibility_confidence').default(0).notNull(),
    eligibilityReasons: text('eligibility_reasons'),
    eligibilityEvidence: text('eligibility_evidence'),
    jobType: varchar('job_type', { length: 64 }),
    url: text('url').notNull(),
    canonicalUrl: text('canonical_url').notNull(),
    description: text('description'),
    salarySnippet: varchar('salary_snippet', { length: 128 }),
    contentHash: varchar('content_hash', { length: 64 }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow().notNull(),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).defaultNow().notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('jobs_source_external_idx').on(table.sourceId, table.sourceJobId),
    index('jobs_content_hash_idx').on(table.contentHash),
    index('jobs_canonical_url_idx').on(table.canonicalUrl),
    index('jobs_eligibility_status_idx').on(table.eligibilityStatus),
    index('jobs_is_active_idx').on(table.isActive),
    index('jobs_published_idx').on(table.publishedAt),
    index('jobs_last_seen_idx').on(table.lastSeenAt),
  ]
);

/**
 * 3. applications
 * User application tracking pipeline enforcing human-in-the-loop review.
 */
export const applications = pgTable(
  'applications',
  {
    id: serial('id').primaryKey(),
    jobId: integer('job_id').references(() => jobs.id, { onDelete: 'cascade' }),
    candidateProfileId: integer('candidate_profile_id').references(() => candidateProfiles.id, { onDelete: 'set null' }),
    company: text('company').notNull(),
    role: text('role').notNull(),
    status: varchar('status', { length: 32 }).default('saved').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    materialsGeneratedAt: timestamp('materials_generated_at', { withTimezone: true }),
    materialsApprovedAt: timestamp('materials_approved_at', { withTimezone: true }),
    exportedAt: timestamp('exported_at', { withTimezone: true }),
    deadline: timestamp('deadline', { withTimezone: true }),
    notes: text('notes'),
    resumeRef: text('resume_ref'),
    coverLetterRef: text('cover_letter_ref'),
    generatedCoverLetter: text('generated_cover_letter'),
    userEditedCoverLetter: text('user_edited_cover_letter'),
    generatedResumeAlignment: text('generated_resume_alignment'),
    generatedKeywords: text('generated_keywords'),
    missingSkills: text('missing_skills'),
    portalUrl: text('portal_url'),
    requiresHumanReview: boolean('requires_human_review').default(true).notNull(),
    contactName: text('contact_name'),
    contactEmail: text('contact_email'),
    salaryOffered: varchar('salary_offered', { length: 64 }),
    followUpDate: timestamp('follow_up_date', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('applications_job_id_unique').on(table.jobId),
    index('applications_status_idx').on(table.status),
    index('applications_job_id_idx').on(table.jobId),
    index('applications_candidate_profile_idx').on(table.candidateProfileId),
    index('applications_follow_up_idx').on(table.followUpDate),
    index('applications_deadline_idx').on(table.deadline),
    index('applications_updated_at_idx').on(table.updatedAt),
  ]
);

/**
 * 4. candidate_profiles
 * Candidate profile for explainable job fit scoring, matching, and application tracking.
 */
export const candidateProfiles = pgTable(
  'candidate_profiles',
  {
    id: serial('id').primaryKey(),
    fullName: text('full_name').notNull(),
    email: text('email'),
    headline: text('headline'),
    skills: text('skills').default('[]').notNull(), // JSON array of string skill tokens
    education: text('education'),
    experienceYears: integer('experience_years').default(0).notNull(),
    experienceSummary: text('experience_summary'),
    preferredRoles: text('preferred_roles').default('[]').notNull(), // JSON array of role strings
    preferredLocations: text('preferred_locations').default('[]').notNull(), // JSON array of location strings
    remotePreference: varchar('remote_preference', { length: 32 }).default('remote_only').notNull(),
    workAuthorization: text('work_authorization'),
    resumeText: text('resume_text'),
    resumeFileName: text('resume_file_name'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  }
);

/**
 * 5. application_events
 * Audit trail and timeline history of application lifecycle events and status transitions.
 */
export const applicationEvents = pgTable(
  'application_events',
  {
    id: serial('id').primaryKey(),
    applicationId: integer('application_id')
      .references(() => applications.id, { onDelete: 'cascade' })
      .notNull(),
    eventType: varchar('event_type', { length: 32 }).notNull(), // 'status_change', 'note_added', 'materials_approved', 'materials_exported', 'follow_up_set', 'follow_up_cleared'
    fromStatus: varchar('from_status', { length: 32 }),
    toStatus: varchar('to_status', { length: 32 }),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('application_events_app_id_idx').on(table.applicationId),
    index('application_events_created_at_idx').on(table.createdAt),
  ]
);

export type JobSource = typeof jobSources.$inferSelect;
export type NewJobSource = typeof jobSources.$inferInsert;

export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;

export type Application = typeof applications.$inferSelect;
export type NewApplication = typeof applications.$inferInsert;

export type CandidateProfile = typeof candidateProfiles.$inferSelect;
export type NewCandidateProfile = typeof candidateProfiles.$inferInsert;

export type ApplicationEvent = typeof applicationEvents.$inferSelect;
export type NewApplicationEvent = typeof applicationEvents.$inferInsert;
