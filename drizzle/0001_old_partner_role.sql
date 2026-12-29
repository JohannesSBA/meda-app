-- The roles of MED-64 replaced "staff". Everyone who had it works as a manager.
UPDATE "organization_members" SET "role" = 'manager' WHERE "role" = 'staff';--> statement-breakpoint
UPDATE "organization_invites" SET "role" = 'manager' WHERE "role" = 'staff';--> statement-breakpoint
-- Databases from before 0000_start.sql still have the table's first name in its key.
DO $$ BEGIN
	IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'auth_attempts_pkey' AND conrelid = '"limit_counts"'::regclass) THEN
		ALTER TABLE "limit_counts" RENAME CONSTRAINT "auth_attempts_pkey" TO "limit_counts_pkey";
	END IF;
END $$;
