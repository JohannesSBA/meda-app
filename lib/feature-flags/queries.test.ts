// @vitest-environment node
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "@/lib/db/test-db";
import { featureFlags } from "@/lib/db/schema";
import { listFeatureFlags, readFeatureFlag, registerFeatureFlags } from "@/lib/feature-flags/queries";
let database: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { database = await createTestDb(); });
afterAll(async () => { await database.close(); });
it("starts disabled, keeps unique keys, and preserves operator choices when registering again", async () => {
  const { db } = database;
  expect(await listFeatureFlags(db)).toHaveLength(2);
  expect(await readFeatureFlag(db, "feature_flags_demo")).toBe(false);
  await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "feature_flags_demo"));
  await registerFeatureFlags(db);
  expect(await listFeatureFlags(db)).toHaveLength(2);
  expect(await readFeatureFlag(db, "feature_flags_demo")).toBe(true);
  expect(await readFeatureFlag(db, "unknown")).toBe(false);
});
