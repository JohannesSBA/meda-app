CREATE TABLE "direct_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"booking_id" uuid,
	"amount_santim" bigint NOT NULL,
	"method" text NOT NULL,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" text,
	CONSTRAINT "direct_payments_amount_positive" CHECK ("direct_payments"."amount_santim" > 0),
	CONSTRAINT "direct_payments_method_known" CHECK ("direct_payments"."method" in ('cash', 'bank_transfer', 'mobile_money'))
);
--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "payment" text DEFAULT 'online' NOT NULL;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "direct_payments_standing_idx" ON "direct_payments" USING btree ("booking_id") WHERE "direct_payments"."undone_at" is null;--> statement-breakpoint
CREATE INDEX "direct_payments_event_idx" ON "direct_payments" USING btree ("event_id");--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_payment_valid" CHECK ("events"."payment" in ('online', 'direct'));--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_direct_needs_partner_and_price" CHECK ("events"."payment" = 'online' or ("events"."organization_id" is not null and "events"."price_santim" > 0));