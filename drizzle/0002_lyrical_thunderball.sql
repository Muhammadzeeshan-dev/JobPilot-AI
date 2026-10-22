CREATE TABLE "candidate_profiles" (
	"id" serial PRIMARY KEY NOT NULL,
	"full_name" text NOT NULL,
	"email" text,
	"headline" text,
	"skills" text DEFAULT '[]' NOT NULL,
	"education" text,
	"experience_years" integer DEFAULT 0 NOT NULL,
	"experience_summary" text,
	"preferred_roles" text DEFAULT '[]' NOT NULL,
	"preferred_locations" text DEFAULT '[]' NOT NULL,
	"remote_preference" varchar(32) DEFAULT 'remote_only' NOT NULL,
	"work_authorization" text,
	"resume_text" text,
	"resume_file_name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "resume_ref" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "cover_letter_ref" text;--> statement-breakpoint
CREATE UNIQUE INDEX "applications_job_id_unique" ON "applications" USING btree ("job_id");