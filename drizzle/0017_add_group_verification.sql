ALTER TABLE "groups" ADD COLUMN "verified_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "groups" ADD COLUMN "verified_by" text;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_verified_by_needs_verified_at" CHECK ("groups"."verified_by" is null or "groups"."verified_at" is not null);