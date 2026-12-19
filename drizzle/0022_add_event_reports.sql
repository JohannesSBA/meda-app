CREATE TABLE "event_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"reporter_id" text,
	"reason" text NOT NULL,
	"note" text,
	"reporter_booked" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_at" timestamp with time zone,
	"dismissed_by" text,
	CONSTRAINT "event_reports_reason_known" CHECK ("event_reports"."reason" in ('fake', 'host-no-show', 'wrong-details', 'unsafe', 'other')),
	CONSTRAINT "event_reports_note_length" CHECK ("event_reports"."note" is null or length("event_reports"."note") <= 500)
);
--> statement-breakpoint
ALTER TABLE "admin_actions" DROP CONSTRAINT "admin_actions_action_known";--> statement-breakpoint
ALTER TABLE "notifications" DROP CONSTRAINT "notifications_kind_known";--> statement-breakpoint
ALTER TABLE "events" ADD COLUMN "sales_paused_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "event_reports_event_reporter_idx" ON "event_reports" USING btree ("event_id","reporter_id");--> statement-breakpoint
CREATE INDEX "event_reports_reporter_idx" ON "event_reports" USING btree ("reporter_id","created_at");--> statement-breakpoint
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_action_known" CHECK ("admin_actions"."action" in ('ban', 'unban', 'delete_account', 'delete_event', 'verify_group', 'unverify_group', 'impersonate_start', 'impersonate_stop', 'release_payout', 'stop_payout', 'lift_host_caps', 'restore_host_caps', 'approve_split_payouts', 'revoke_split_payouts', 'dismiss_reports'));--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_kind_known" CHECK ("notifications"."kind" in ('booking_confirmed', 'payment_received', 'event_changed', 'event_cancelled', 'group_game', 'host_message', 'hold_expired', 'sales_paused', 'sales_resumed'));