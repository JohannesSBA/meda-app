CREATE TABLE "check_in_problems" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"booking_id" uuid,
	"reason" text NOT NULL,
	"arrived_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "check_in_problems_reason_known" CHECK ("check_in_problems"."reason" in ('already-in', 'not-found', 'other-event', 'not-confirmed', 'bad-code'))
);
--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "check_in_id" uuid;--> statement-breakpoint
ALTER TABLE "check_in_problems" ADD CONSTRAINT "check_in_problems_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_in_problems" ADD CONSTRAINT "check_in_problems_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "check_in_problems_event_idx" ON "check_in_problems" USING btree ("event_id","arrived_at");