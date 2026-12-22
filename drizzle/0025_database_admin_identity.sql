CREATE TABLE "admin_identity_bootstrap" (
	"key" text PRIMARY KEY NOT NULL,
	"completed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "user_profiles" ADD COLUMN "is_admin" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Materialize existing sign-ins that have never acted. Local Postgres has no Neon auth table.
DO $$
BEGIN
  IF to_regclass('neon_auth."user"') IS NOT NULL THEN
    EXECUTE 'INSERT INTO user_profiles (user_id, name, email, created_at)
      SELECT u."id"::text, coalesce(nullif(trim(u."name"), ''''), u."email", u."id"::text), u."email", u."createdAt"
      FROM neon_auth."user" AS u ON CONFLICT (user_id) DO NOTHING';
  END IF;
END $$;
