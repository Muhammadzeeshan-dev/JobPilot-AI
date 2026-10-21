CREATE TABLE "applications" (
	"id" serial PRIMARY KEY NOT NULL,
	"job_id" integer,
	"company" varchar(256) NOT NULL,
	"role" varchar(256) NOT NULL,
	"status" varchar(32) DEFAULT 'saved' NOT NULL,
	"applied_at" timestamp with time zone,
	"deadline" timestamp with time zone,
	"notes" text,
	"portal_url" text,
	"requires_human_review" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "job_sources" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(128) NOT NULL,
	"slug" varchar(64) NOT NULL,
	"base_url" text NOT NULL,
	"feed_url" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"poll_interval_minutes" integer DEFAULT 360 NOT NULL,
	"last_polled_at" timestamp with time zone,
	"last_success_at" timestamp with time zone,
	"error_count" integer DEFAULT 0 NOT NULL,
	"last_error_message" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_sources_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "jobs" (
	"id" serial PRIMARY KEY NOT NULL,
	"source_id" integer,
	"source_job_id" varchar(256) NOT NULL,
	"title" varchar(256) NOT NULL,
	"normalized_title" varchar(256) NOT NULL,
	"company" varchar(256) NOT NULL,
	"normalized_company" varchar(256) NOT NULL,
	"location" varchar(256),
	"is_remote" boolean DEFAULT true NOT NULL,
	"eligibility_status" varchar(32) DEFAULT 'unknown' NOT NULL,
	"eligibility_confidence" integer DEFAULT 0 NOT NULL,
	"eligibility_reasons" text,
	"eligibility_evidence" text,
	"job_type" varchar(64),
	"url" text NOT NULL,
	"canonical_url" text NOT NULL,
	"description" text,
	"salary_snippet" varchar(128),
	"content_hash" varchar(64) NOT NULL,
	"published_at" timestamp with time zone,
	"discovered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_job_id_jobs_id_fk" FOREIGN KEY ("job_id") REFERENCES "public"."jobs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "jobs" ADD CONSTRAINT "jobs_source_id_job_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."job_sources"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_status_idx" ON "applications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "applications_job_id_idx" ON "applications" USING btree ("job_id");--> statement-breakpoint
CREATE INDEX "applications_deadline_idx" ON "applications" USING btree ("deadline");--> statement-breakpoint
CREATE INDEX "job_sources_active_idx" ON "job_sources" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "job_sources_last_polled_idx" ON "job_sources" USING btree ("last_polled_at");--> statement-breakpoint
CREATE UNIQUE INDEX "jobs_source_external_idx" ON "jobs" USING btree ("source_id","source_job_id");--> statement-breakpoint
CREATE INDEX "jobs_content_hash_idx" ON "jobs" USING btree ("content_hash");--> statement-breakpoint
CREATE INDEX "jobs_canonical_url_idx" ON "jobs" USING btree ("canonical_url");--> statement-breakpoint
CREATE INDEX "jobs_eligibility_status_idx" ON "jobs" USING btree ("eligibility_status");--> statement-breakpoint
CREATE INDEX "jobs_is_active_idx" ON "jobs" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX "jobs_published_idx" ON "jobs" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "jobs_last_seen_idx" ON "jobs" USING btree ("last_seen_at");