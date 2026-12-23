CREATE TABLE "event_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"repeats" text NOT NULL,
	"interval_weeks" integer,
	"weekdays" integer[] NOT NULL,
	"month_week" integer,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"max_dates" integer,
	"start_time" time(0) NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"venue" text NOT NULL,
	"area" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"duration_minutes" integer NOT NULL,
	"price_santim" integer NOT NULL,
	"capacity" integer NOT NULL,
	"visibility" text NOT NULL,
	"payment" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_series_pattern_valid" CHECK ((case "event_series"."repeats"
        when 'weekly' then "event_series"."interval_weeks" between 1 and 4 and "event_series"."month_week" is null
        when 'monthly' then "event_series"."month_week" between 1 and 5 and "event_series"."interval_weeks" is null and cardinality("event_series"."weekdays") = 1
        else false end) is true),
	CONSTRAINT "event_series_weekdays_valid" CHECK (cardinality("event_series"."weekdays") > 0 and "event_series"."weekdays" <@ array[1, 2, 3, 4, 5, 6, 7]),
	CONSTRAINT "event_series_one_end" CHECK (num_nonnulls("event_series"."ends_on", "event_series"."max_dates") <= 1),
	CONSTRAINT "event_series_max_dates_positive" CHECK ("event_series"."max_dates" > 0),
	CONSTRAINT "event_series_visibility_valid" CHECK ("event_series"."visibility" in ('private', 'link', 'public')),
	CONSTRAINT "event_series_payment_valid" CHECK ("event_series"."payment" in ('online', 'direct') and ("event_series"."payment" = 'online' or "event_series"."price_santim" > 0))
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "series_id" uuid;--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "series_date" date;--> statement-breakpoint
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "event_series_organization_idx" ON "event_series" USING btree ("organization_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_series_id_event_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."event_series"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "events_series_date_idx" ON "events" USING btree ("series_id","series_date");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_series_whole" CHECK (("events"."series_id" is null) = ("events"."series_date" is null));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_series_needs_partner" CHECK ("events"."series_id" is null or "events"."organization_id" is not null);--> statement-breakpoint
INSERT INTO "feature_flags" ("key") VALUES ('recurring_events') ON CONFLICT ("key") DO NOTHING;