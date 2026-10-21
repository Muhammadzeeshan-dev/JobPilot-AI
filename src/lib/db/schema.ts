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
 * Registry of platforms and RSS/API feeds scanned for job postings.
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
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('job_sources_active_idx').on(table.isActive),
  ]
);

/**
 * 2. jobs
 * Normalized job postings discovered across sources.
 * Storing publishedAt as nullable per specification.
 */
export const jobs = pgTable(
  'jobs',
  {
    id: serial('id').primaryKey(),
    sourceId: integer('source_id').references(() => jobSources.id, { onDelete: 'set null' }),
    sourceJobId: varchar('source_job_id', { length: 256 }),
    title: varchar('title', { length: 256 }).notNull(),
    company: varchar('company', { length: 256 }).notNull(),
    location: varchar('location', { length: 256 }),
    isRemote: boolean('is_remote').default(true).notNull(),
    openToPakistan: boolean('open_to_pakistan').default(false).notNull(),
    jobType: varchar('job_type', { length: 64 }),
    url: text('url').notNull(),
    description: text('description'),
    salarySnippet: varchar('salary_snippet', { length: 128 }),
    contentHash: varchar('content_hash', { length: 64 }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    discoveredAt: timestamp('discovered_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('jobs_source_external_idx').on(table.sourceId, table.sourceJobId),
    index('jobs_open_pk_idx').on(table.openToPakistan),
    index('jobs_remote_idx').on(table.isRemote),
    index('jobs_published_idx').on(table.publishedAt),
    index('jobs_discovered_idx').on(table.discoveredAt),
    index('jobs_hash_idx').on(table.contentHash),
  ]
);

/**
 * 3. applications
 * User application tracking pipeline with human-in-the-loop approval enforcement.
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
