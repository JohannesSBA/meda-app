CREATE TABLE "host_limits" (
	"user_id" text PRIMARY KEY NOT NULL,
	"caps_lifted_at" timestamp with time zone,
	"caps_lifted_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_actions" DROP CONSTRAINT "admin_actions_action_known";--> statement-breakpoint
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_action_known" CHECK ("admin_actions"."action" in ('ban', 'unban', 'delete_account', 'delete_event', 'verify_group', 'unverify_group', 'impersonate_start', 'impersonate_stop', 'release_payout', 'stop_payout', 'lift_host_caps', 'restore_host_caps', 'approve_split_payouts', 'revoke_split_payouts'));