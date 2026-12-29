// @vitest-environment node
import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "@/tests/support/test-db";
import { featureFlagChanges, featureFlags, users } from "@/lib/db/schema";
import { listFeatureFlags, listFlagChanges, lockAdminRole, lockFeatureFlag, readFeatureFlag, registerFeatureFlags, saveFlagChange } from "@/lib/feature-flags/queries";
import { FEATURE_KEYS } from "@/lib/feature-flags/rules";
let database: Awaited<ReturnType<typeof createTestDb>>;
beforeAll(async () => { database = await createTestDb(); });
afterAll(async () => { await database.close(); });
it("starts disabled, keeps unique keys, and preserves operator choices when registering again", async () => {
  const { db } = database;
  expect(await listFeatureFlags(db)).toHaveLength(FEATURE_KEYS.length);
  expect(await readFeatureFlag(db, "feature_flags_demo")).toBe(false);
  await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "feature_flags_demo"));
  await registerFeatureFlags(db);
  expect(await listFeatureFlags(db)).toHaveLength(FEATURE_KEYS.length);
  expect(await readFeatureFlag(db, "feature_flags_demo")).toBe(true);
  expect(await readFeatureFlag(db, "unknown")).toBe(false);
});

it("knows only current admins, including people it has never seen", async () => {
  const { db } = database;
  await db.insert(users).values([{ id: "flag-admin", name: "Admin", email: "admin@example.com", role: "admin", twoFactorEnabled: true }, { id: "flag-regular", name: "Regular", email: "regular@example.com" }]);
  expect(await lockAdminRole(db, "flag-admin")).toBe(true);
  expect(await lockAdminRole(db, "flag-regular")).toBe(false);
  expect(await lockAdminRole(db, "nobody")).toBe(false);
});
it("saves each change as the next version with its history, newest first and limited", async () => {
  const { db } = database;
  await db.delete(featureFlagChanges);
  await db.update(featureFlags).set({ enabled: false, version: 0 });
  for (const [enabled, minute] of [[true, 1], [false, 2]] as const) {
    const flag = await lockFeatureFlag(db, "chapa_payments");
    if (!flag) throw new Error("expected the registered flag");
    await saveFlagChange(db, { flag, enabled, actorId: "flag-admin", now: new Date(Date.UTC(2099, 0, 1, 0, minute)) });
  }
  expect(await lockFeatureFlag(db, "chapa_payments")).toMatchObject({ enabled: false, version: 2 });
  expect(await lockFeatureFlag(db, "feature_flags_demo")).toMatchObject({ version: 0 });
  expect(await listFlagChanges(db, 10)).toMatchObject([
    { key: "chapa_payments", actorId: "flag-admin", oldEnabled: true, newEnabled: false, version: 2 },
    { oldEnabled: false, newEnabled: true, version: 1 },
  ]);
  expect(await listFlagChanges(db, 1)).toHaveLength(1);
});
