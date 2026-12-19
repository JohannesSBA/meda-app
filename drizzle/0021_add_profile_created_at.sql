ALTER TABLE "user_profiles" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
-- Existing people: the earliest thing Meda knows they did (issue #84).
UPDATE "user_profiles" AS p SET "created_at" = least(
  p."updated_at",
  (SELECT min(e."created_at") FROM "events" e WHERE e."organizer_id" = p."user_id"),
  (SELECT min(b."created_at") FROM "bookings" b WHERE b."user_id" = p."user_id"),
  (SELECT min(m."joined_at") FROM "group_members" m WHERE m."user_id" = p."user_id"),
  (SELECT min(g."created_at") FROM "groups" g WHERE g."created_by" = p."user_id")
);--> statement-breakpoint
-- On Neon, the sign-up date itself, when it is earlier. Local Postgres has no neon_auth schema.
DO $$
BEGIN
  IF to_regclass('neon_auth."user"') IS NOT NULL THEN
    EXECUTE 'UPDATE "user_profiles" AS p SET "created_at" = u."createdAt"
      FROM neon_auth."user" AS u
      WHERE u."id"::text = p."user_id" AND u."createdAt" < p."created_at"';
  END IF;
END $$;
