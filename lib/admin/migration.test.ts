// @vitest-environment node
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { expect, it } from "vitest";
import * as schema from "@/lib/db/schema";

it("backfills previously inactive Neon users as non-admins, including blank names", async () => {
  const client = new PGlite();
  try {
    await client.exec(`CREATE SCHEMA neon_auth;
      CREATE TABLE neon_auth."user" (id text PRIMARY KEY, name text, email text NOT NULL, "createdAt" timestamptz NOT NULL);
      INSERT INTO neon_auth."user" VALUES
        ('inactive', 'Hana', 'hana@example.com', '2026-01-01T00:00:00Z'),
        ('blank', ' ', 'blank@example.com', '2026-01-02T00:00:00Z');`);
    const db = drizzle({ client, schema });
    await migrate(db, { migrationsFolder: "./drizzle" });
    expect(await db.select().from(schema.userProfiles).orderBy(schema.userProfiles.userId)).toMatchObject([
      { userId: "blank", name: "blank@example.com", isAdmin: false, createdAt: new Date("2026-01-02T00:00:00Z") },
      { userId: "inactive", name: "Hana", isAdmin: false, createdAt: new Date("2026-01-01T00:00:00Z") },
    ]);
  } finally { await client.close(); }
});
