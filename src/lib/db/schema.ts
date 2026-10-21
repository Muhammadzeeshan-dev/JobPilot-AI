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
    title: varchar('title', { length: 256 }).notNull(),
    normalizedTitle: varchar('normalized_title', { length: 256 }).notNull(),
    company: varchar('company', { length: 256 }).notNull(),
    normalizedCompany: varchar('normalized_company', { length: 256 }).notNull(),
    location: varchar('location', { length: 256 }),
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
    company: varchar('company', { length: 256 }).notNull(),
    role: varchar('role', { length: 256 }).notNull(),
    status: varchar('status', { length: 32 }).default('saved').notNull(),
    appliedAt: timestamp('applied_at', { withTimezone: true }),
    deadline: timestamp('deadline', { withTimezone: true }),
    notes: text('notes'),
    portalUrl: text('portal_url'),
    requiresHumanReview: boolean('requires_human_review').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('applications_status_idx').on(table.status),
    index('applications_job_id_idx').on(table.jobId),
    index('applications_deadline_idx').on(table.deadline),
  ]
);

export type JobSource = typeof jobSources.$inferSelect;
export type NewJobSource = typeof jobSources.$inferInsert;

export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;

export type Application = typeof applications.$inferSelect;
export type NewApplication = typeof applications.$inferInsert;
