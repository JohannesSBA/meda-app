CREATE TABLE "host_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid,
	"host_id" text,
	"amount_santim" integer NOT NULL,
	"fee_santim" integer NOT NULL,
	"status" text NOT NULL,
	"review_reason" text,
	"due_at" timestamp with time zone NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"transfer_reference" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "host_payouts_amount_positive" CHECK ("host_payouts"."amount_santim" > 0),
	CONSTRAINT "host_payouts_fee_not_negative" CHECK ("host_payouts"."fee_santim" >= 0),
	CONSTRAINT "host_payouts_status_known" CHECK ("host_payouts"."status" in ('review', 'due', 'sending', 'paid', 'failed', 'cancelled')),
	CONSTRAINT "host_payouts_review_has_reason" CHECK ("host_payouts"."status" <> 'review' or "host_payouts"."review_reason" is not null)
);
--> statement-breakpoint
ALTER TABLE "admin_actions" DROP CONSTRAINT "admin_actions_action_known";--> statement-breakpoint
ALTER TABLE "host_payouts" ADD CONSTRAINT "host_payouts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "host_payouts_event_idx" ON "host_payouts" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "host_payouts_transfer_reference_idx" ON "host_payouts" USING btree ("transfer_reference");--> statement-breakpoint
CREATE INDEX "host_payouts_status_idx" ON "host_payouts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "host_payouts_host_idx" ON "host_payouts" USING btree ("host_id");--> statement-breakpoint
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_action_known" CHECK ("admin_actions"."action" in ('ban', 'unban', 'delete_account', 'delete_event', 'verify_group', 'unverify_group', 'impersonate_start', 'impersonate_stop', 'release_payout', 'stop_payout'));