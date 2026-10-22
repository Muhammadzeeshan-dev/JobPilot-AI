ALTER TABLE "applications" ADD COLUMN "candidate_profile_id" integer;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "materials_generated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "materials_approved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "exported_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "generated_cover_letter" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "user_edited_cover_letter" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "generated_resume_alignment" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "generated_keywords" text;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "missing_skills" text;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_candidate_profile_id_candidate_profiles_id_fk" FOREIGN KEY ("candidate_profile_id") REFERENCES "public"."candidate_profiles"("id") ON DELETE set null ON UPDATE no action;