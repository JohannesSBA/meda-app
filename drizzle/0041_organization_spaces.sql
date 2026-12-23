CREATE TABLE "organization_spaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_spaces_partner_key" UNIQUE("id","organization_id"),
	CONSTRAINT "organization_spaces_name_not_blank" CHECK (length(trim("organization_spaces"."name")) > 0)
);
--> statement-breakpoint
ALTER TABLE "event_series" ADD COLUMN "space_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "space_id" uuid;--> statement-breakpoint
ALTER TABLE "organization_spaces" ADD CONSTRAINT "organization_spaces_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_spaces_name_idx" ON "organization_spaces" USING btree ("organization_id",lower("name"));--> statement-breakpoint
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_space_fk" FOREIGN KEY ("space_id","organization_id") REFERENCES "public"."organization_spaces"("id","organization_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_space_fk" FOREIGN KEY ("space_id","organization_id") REFERENCES "public"."organization_spaces"("id","organization_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "events_space_idx" ON "events" USING btree ("space_id","starts_at") WHERE "events"."space_id" is not null;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_space_needs_partner" CHECK ("events"."space_id" is null or "events"."organization_id" is not null);