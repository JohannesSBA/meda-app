CREATE TABLE "space_closures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"space_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "space_closures_reason_not_blank" CHECK (length(trim("space_closures"."reason")) > 0),
	CONSTRAINT "space_closures_start_before_end" CHECK ("space_closures"."starts_at" < "space_closures"."ends_at")
);
--> statement-breakpoint
CREATE TABLE "space_hours" (
	"space_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"opens_minute" integer NOT NULL,
	"closes_minute" integer NOT NULL,
	CONSTRAINT "space_hours_space_id_weekday_pk" PRIMARY KEY("space_id","weekday"),
	CONSTRAINT "space_hours_weekday_valid" CHECK ("space_hours"."weekday" between 1 and 7),
	CONSTRAINT "space_hours_open_before_close" CHECK (0 <= "space_hours"."opens_minute" and "space_hours"."opens_minute" < "space_hours"."closes_minute" and "space_hours"."closes_minute" <= 1440)
);
--> statement-breakpoint
ALTER TABLE "organization_spaces" ADD COLUMN "hourly_rate_santim" integer;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "area" text;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "latitude" double precision;--> statement-breakpoint
ALTER TABLE "organizations" ADD COLUMN "longitude" double precision;--> statement-breakpoint
ALTER TABLE "space_closures" ADD CONSTRAINT "space_closures_space_id_organization_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."organization_spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_hours" ADD CONSTRAINT "space_hours_space_id_organization_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."organization_spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "space_closures_space_idx" ON "space_closures" USING btree ("space_id","starts_at");--> statement-breakpoint
ALTER TABLE "organization_spaces" ADD CONSTRAINT "organization_spaces_rate_positive" CHECK ("organization_spaces"."hourly_rate_santim" > 0);--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_place_whole" CHECK (num_nonnulls("organizations"."area", "organizations"."latitude", "organizations"."longitude") in (0, 3));--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_latitude_range" CHECK ("organizations"."latitude" between -90 and 90);--> statement-breakpoint
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_longitude_range" CHECK ("organizations"."longitude" between -180 and 180);