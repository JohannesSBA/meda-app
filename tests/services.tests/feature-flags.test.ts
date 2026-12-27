// @vitest-environment node
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb } from "@/tests/support/test-db";
import { featureFlags } from "@/lib/db/schema";
let database: Awaited<ReturnType<typeof createTestDb>>;
vi.mock("@/lib/db/client", () => ({ getDb: () => database.db }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/errors", () => ({ reportError }));
const { featureEnabled, loadClientFlags } = await import("@/lib/feature-flags/service");
beforeAll(async () => { database = await createTestDb(); });
afterAll(async () => { await database.close(); });
it("uses the next committed value without deployment or cache, and denies unknown flags", async () => {
  expect(await featureEnabled("feature_flags_demo")).toBe(false);
  await database.db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "feature_flags_demo"));
  expect(await featureEnabled("feature_flags_demo")).toBe(true);
  expect(await featureEnabled("__proto__")).toBe(false);
  expect(await loadClientFlags()).toEqual({ feature_flags_demo: true, chapa_payments: false, public_marketplace: false });
  await database.db.delete(featureFlags).where(eq(featureFlags.key, "feature_flags_demo"));
  expect(await featureEnabled("feature_flags_demo")).toBe(false);
});
it("reports unavailable storage and fails closed on backend and client reads", async () => {
  const spy = vi.spyOn(database.db, "select").mockImplementation(() => { throw new Error("storage unavailable"); });
  try {
    expect(await featureEnabled("chapa_payments")).toBe(false);
    expect(await loadClientFlags()).toEqual({});
    expect(reportError).toHaveBeenCalledTimes(2);
  } finally { spy.mockRestore(); }
});
