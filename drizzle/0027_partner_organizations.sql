CREATE TABLE "organization_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"code_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "organization_invites_email_lowercase" CHECK ("organization_invites"."email" = lower("organization_invites"."email")),
	CONSTRAINT "organization_invites_role_known" CHECK ("organization_invites"."role" in ('owner', 'staff'))
);
--> statement-breakpoint
CREATE TABLE "organization_members" (
	"user_id" text PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"role" text NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_members_role_known" CHECK ("organization_members"."role" in ('owner', 'staff'))
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"deal_amount_santim" integer NOT NULL,
	"deal_period" text NOT NULL,
	"paid_until" date,
	"notes" text,
	"paused_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_name_not_blank" CHECK (length(trim("organizations"."name")) > 0),
	CONSTRAINT "organizations_deal_amount_positive" CHECK ("organizations"."deal_amount_santim" > 0),
	CONSTRAINT "organizations_deal_period_known" CHECK ("organizations"."deal_period" in ('month', 'year'))
);
--> statement-breakpoint
ALTER TABLE "admin_actions" DROP CONSTRAINT "admin_actions_action_known";--> statement-breakpoint
ALTER TABLE "admin_actions" DROP CONSTRAINT "admin_actions_target_known";--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invites_email_idx" ON "organization_invites" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invites_code_idx" ON "organization_invites" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "organization_invites_organization_idx" ON "organization_invites" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "organization_members_organization_idx" ON "organization_members" USING btree ("organization_id");--> statement-breakpoint
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_action_known" CHECK ("admin_actions"."action" in ('ban', 'unban', 'delete_account', 'delete_event', 'verify_group', 'unverify_group', 'impersonate_start', 'impersonate_stop', 'release_payout', 'stop_payout', 'lift_host_caps', 'restore_host_caps', 'approve_split_payouts', 'revoke_split_payouts', 'dismiss_reports', 'clear_review', 'create_partner', 'edit_partner', 'record_partner_payment', 'pause_partner', 'resume_partner', 'invite_partner_owner'));--> statement-breakpoint
ALTER TABLE "admin_actions" ADD CONSTRAINT "admin_actions_target_known" CHECK ("admin_actions"."target_kind" in ('account', 'event', 'group', 'organization'));--> statement-breakpoint
INSERT INTO "feature_flags" ("key") VALUES ('partner_workspace') ON CONFLICT ("key") DO NOTHING;
