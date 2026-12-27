CREATE TABLE "booking_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"action" text NOT NULL,
	"was" jsonb,
	"changed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_changes_action_known" CHECK ("booking_changes"."action" in ('booked', 'changed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "money_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"category" text NOT NULL,
	"amount_santim" bigint NOT NULL,
	"method" text NOT NULL,
	"day" date NOT NULL,
	"space_id" uuid,
	"note" text,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by" text,
	CONSTRAINT "money_entries_amount_positive" CHECK ("money_entries"."amount_santim" > 0),
	CONSTRAINT "money_entries_method_known" CHECK ("money_entries"."method" in ('cash', 'bank_transfer', 'mobile_money', 'other')),
	CONSTRAINT "money_entries_category_of_kind" CHECK ((kind = 'expense' and category in ('salaries', 'electricity', 'water', 'maintenance', 'equipment', 'cleaning', 'marketing', 'other')) or (kind = 'income' and category in ('equipment_rental', 'tournaments', 'football_events', 'other')))
);
--> statement-breakpoint
ALTER TABLE "direct_payments" DROP CONSTRAINT "direct_payments_method_known";--> statement-breakpoint
DROP INDEX "direct_payments_standing_idx";--> statement-breakpoint
ALTER TABLE "booking_changes" ADD CONSTRAINT "booking_changes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_changes" ADD CONSTRAINT "booking_changes_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_removed_by_users_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_space_fk" FOREIGN KEY ("space_id","organization_id") REFERENCES "public"."organization_spaces"("id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "booking_changes_booking_idx" ON "booking_changes" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE INDEX "money_entries_partner_idx" ON "money_entries" USING btree ("organization_id","day");--> statement-breakpoint
CREATE INDEX "direct_payments_standing_idx" ON "direct_payments" USING btree ("booking_id") WHERE "direct_payments"."undone_at" is null;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_method_known" CHECK ("direct_payments"."method" in ('cash', 'bank_transfer', 'mobile_money', 'other'));