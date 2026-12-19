ALTER TABLE "user_profiles" ADD COLUMN "host_terms_version" text;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "host_terms_accepted_at" timestamp with time zone;