-- Issue #77: no two groups share a name, ignoring case and outer spaces.
-- Groups made before this rule may already share one. The oldest keeps it; later ones get " (2)",
-- " (3)" and so on, so the index can be built. Organizers can rename them afterwards.
WITH ranked AS (
	SELECT "id", row_number() OVER (PARTITION BY lower(btrim("name")) ORDER BY "created_at", "id") AS "n"
	FROM "groups"
)
UPDATE "groups" SET "name" = left(btrim("groups"."name"), 54) || ' (' || ranked."n" || ')'
FROM ranked
WHERE ranked."id" = "groups"."id" AND ranked."n" > 1;--> statement-breakpoint
CREATE UNIQUE INDEX "groups_name_unique_idx" ON "groups" USING btree (lower(btrim("name")));
