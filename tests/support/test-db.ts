import { inArray } from "drizzle-orm";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";

/**
 * A fresh in-memory Postgres (PGlite) with every migration in `drizzle/` applied, for tests.
 * `onQuery` sees each SQL statement run after the migrations, for tests of lock order (PGlite runs
 * one transaction at a time, so it can't show a deadlock itself). `enableChapa` and `openPublicSide`
 * turn those flags on; all flags start off. Call `close()` when done.
 */
export async function createTestDb({ onQuery, enableChapa = false, openPublicSide = false }: { onQuery?: (query: string) => void; enableChapa?: boolean; openPublicSide?: boolean } = {}): Promise<{ db: Database; close: () => Promise<void> }> {
  const client = new PGlite();
  let migrated = false;
  const db = drizzle({ client, schema, logger: { logQuery: (query) => { if (migrated) onQuery?.(query); } } });
  await migrate(db, { migrationsFolder: "./drizzle" });
  const flagsOn = [...(enableChapa ? ["chapa_payments"] : []), ...(openPublicSide ? ["public_marketplace"] : [])];
  if (flagsOn.length > 0) await db.update(schema.featureFlags).set({ enabled: true }).where(inArray(schema.featureFlags.key, flagsOn));
  migrated = true;
  return { db, close: () => client.close() };
}
