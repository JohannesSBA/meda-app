CREATE TABLE "organization_setups" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"offers" text,
	"skipped_steps" text[] DEFAULT '{}'::text[] NOT NULL,
	"closed_at" timestamp with time zone,
	CONSTRAINT "organization_setups_offers_known" CHECK ("organization_setups"."offers" in ('pitches', 'events', 'both')),
	CONSTRAINT "organization_setups_steps_known" CHECK ("organization_setups"."skipped_steps" <@ array['welcome', 'pitches', 'place', 'team', 'first']::text[])
);
--> statement-breakpoint
ALTER TABLE "organization_setups" ADD CONSTRAINT "organization_setups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;