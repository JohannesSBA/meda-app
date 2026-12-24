ALTER TABLE "organization_invites" DROP CONSTRAINT "organization_invites_role_known";--> statement-breakpoint
ALTER TABLE "organization_members" DROP CONSTRAINT "organization_members_role_known";--> statement-breakpoint
-- Staff could do what managers do now, without the reports.
UPDATE "organization_invites" SET "role" = 'manager' WHERE "role" = 'staff';--> statement-breakpoint
UPDATE "organization_members" SET "role" = 'manager' WHERE "role" = 'staff';--> statement-breakpoint
ALTER TABLE "organization_invites" ADD COLUMN "sees_reports" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_members" ADD COLUMN "sees_reports" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_reports_managers" CHECK (not "organization_invites"."sees_reports" or "organization_invites"."role" = 'manager');--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_role_known" CHECK ("organization_invites"."role" in ('owner', 'manager', 'receptionist', 'accountant'));--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_reports_managers" CHECK (not "organization_members"."sees_reports" or "organization_members"."role" = 'manager');--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_role_known" CHECK ("organization_members"."role" in ('owner', 'manager', 'receptionist', 'accountant'));