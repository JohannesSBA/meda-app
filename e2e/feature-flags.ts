import { eq, sql } from "drizzle-orm";
import type { FeatureKey } from "@/lib/feature-flags/rules";
import type { openTestDatabase } from "./database";

/**
 * Flags are global, so two tests changing the same one (or the same test on both Playwright
 * projects) would see each other's toggles. Runs `test` alone with the flag, starting from off
 * with no history, and turns it off again afterwards.
 */
export async function withFlagToItself(database: ReturnType<typeof openTestDatabase>, key: FeatureKey, test: () => Promise<void>): Promise<void> {
  const { featureFlagChanges, featureFlags } = database.schema;
  const reset = async () => {
    await database.db.delete(featureFlagChanges).where(eq(featureFlagChanges.key, key));
    await database.db.update(featureFlags).set({ enabled: false, version: 0 }).where(eq(featureFlags.key, key));
  };
  // The transaction only holds the lock; the test and the app use other connections.
  await database.db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`e2e-flag:${key}`}))`);
    await reset();
    try {
      await test();
    } finally {
      await reset();
    }
  });
}
