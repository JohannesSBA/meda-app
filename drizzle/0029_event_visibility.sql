ALTER TABLE "events" ADD COLUMN "visibility" text DEFAULT 'public' NOT NULL;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_visibility_valid" CHECK ("events"."visibility" in ('private', 'link', 'public'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_hidden_needs_partner" CHECK ("events"."visibility" = 'public' or "events"."organization_id" is not null);