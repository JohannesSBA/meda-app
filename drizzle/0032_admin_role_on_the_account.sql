ALTER TABLE "users" ADD COLUMN "role" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_role_known" CHECK ("users"."role" in ('user', 'admin'));--> statement-breakpoint
UPDATE "users" SET "role" = 'admin' FROM "user_profiles" WHERE "user_profiles"."user_id" = "users"."id" AND "user_profiles"."is_admin";--> statement-breakpoint
ALTER TABLE "user_profiles" DROP COLUMN "is_admin";--> statement-breakpoint
DROP TABLE "admin_identity_bootstrap";--> statement-breakpoint
ALTER TABLE "feature_flag_changes" DROP CONSTRAINT "feature_flag_changes_actor_id_user_profiles_user_id_fk";--> statement-breakpoint
UPDATE "feature_flag_changes" SET "actor_id" = NULL WHERE "actor_id" NOT IN (SELECT "id" FROM "users");--> statement-breakpoint
ALTER TABLE "feature_flag_changes" ADD CONSTRAINT "feature_flag_changes_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;