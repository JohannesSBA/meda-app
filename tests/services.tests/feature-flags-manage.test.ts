// @vitest-environment node
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createTestDb } from "@/tests/support/test-db";
import { featureFlagChanges, featureFlags, users } from "@/lib/db/schema";
let database: Awaited<ReturnType<typeof createTestDb>>;
const session = vi.hoisted(() => vi.fn());
vi.mock("@/lib/db/client", () => ({ getDb: () => database.db }));
vi.mock("@/lib/auth/server", () => ({ getSignedInSession: session, getSignedInUser: async () => (await session())?.user ?? null }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { changeFeatureFlag, loadFlagManagement } = await import("@/lib/feature-flags/manage");
const adminRoute = await import("@/app/api/admin/feature-flags/route");
const clientRoute = await import("@/app/api/feature-flags/route");
beforeAll(async () => { database = await createTestDb(); });
afterAll(async () => { await database.close(); });
beforeEach(async () => {
  const { db } = database;
  await db.delete(featureFlagChanges);
  await db.delete(users);
  await db.insert(users).values([{ id: "admin", name: "Admin", email: "admin@example.com", role: "admin", twoFactorEnabled: true }, { id: "regular", name: "Regular", email: "regular@example.com" }]);
  await db.update(featureFlags).set({ enabled: false, version: 0 });
  session.mockResolvedValue({ user: { id: "admin" }, impersonatedBy: null });
});
const change = { key: "feature_flags_demo", enabled: true, version: 0 };
// The server listens on another address than the public one, as it does in the container.
vi.stubEnv("APP_URL", "https://meda.test");
function patch(body: string, origin: string | null = "https://meda.test") {
  return new Request("http://0.0.0.0:3000/api/admin/feature-flags", { method: "PATCH", headers: origin ? { origin } : {}, body });
}
it("persists toggles with accurate audit history, rejects stale versions and leaves no-ops alone", async () => {
  expect(await changeFeatureFlag(change)).toEqual({ ok: true });
  expect(await changeFeatureFlag(change)).toEqual({ ok: false, reason: "conflict" });
  expect(await changeFeatureFlag({ ...change, version: 1 })).toEqual({ ok: true });
  let data = await loadFlagManagement();
  expect(data?.history).toHaveLength(1);
  expect(data?.history[0]).toMatchObject({ actorId: "admin", oldEnabled: false, newEnabled: true, version: 1 });
  await changeFeatureFlag({ ...change, enabled: false, version: 1 });
  data = await loadFlagManagement();
  expect(data?.history).toHaveLength(2);
  expect(data?.flags.find(f => f.key === change.key)).toMatchObject({ enabled: false, version: 2 });
});
it("serializes competing writes and rejects one stale update", async () => {
  const results = await Promise.all([changeFeatureFlag(change), changeFeatureFlag(change)]);
  expect(results.filter(r => r.ok)).toHaveLength(1);
  expect(results.filter(r => !r.ok && r.reason === "conflict")).toHaveLength(1);
});
it("rejects signed-out, non-admin, impersonated, revoked and malformed callers", async () => {
  for (const value of [null, { user: { id: "regular" }, impersonatedBy: null }, { user: { id: "admin" }, impersonatedBy: "other" }]) {
    session.mockResolvedValue(value);
    expect(await changeFeatureFlag(change)).toEqual({ ok: false, reason: "forbidden" });
    expect(await loadFlagManagement()).toBeNull();
    expect((await adminRoute.GET()).status).toBe(404);
  }
  session.mockResolvedValue({ user: { id: "admin" }, impersonatedBy: null });
  expect(await changeFeatureFlag({ ...change, enabled: "true" })).toEqual({ ok: false, reason: "invalid" });
  await database.db.update(users).set({ role: "user" }).where(eq(users.id, "admin"));
  expect(await changeFeatureFlag(change)).toEqual({ ok: false, reason: "forbidden" });
  expect(await database.db.select().from(featureFlagChanges)).toHaveLength(0);
});
it("checks CSRF, JSON shape, no-store read access and client-safe output at API boundaries", async () => {
  expect((await adminRoute.PATCH(patch(JSON.stringify(change), "https://elsewhere.test"))).status).toBe(403);
  expect((await adminRoute.PATCH(patch(JSON.stringify(change), null))).status).toBe(403);
  expect((await adminRoute.PATCH(patch("bad json"))).status).toBe(400);
  expect((await adminRoute.PATCH(patch(JSON.stringify({ ...change, key: "other" })))).status).toBe(400);
  expect((await adminRoute.PATCH(patch(JSON.stringify(change)))).status).toBe(200);
  expect((await adminRoute.PATCH(patch(JSON.stringify(change)))).status).toBe(409);
  const response = await clientRoute.GET();
  expect(await response.json()).toEqual({ feature_flags_demo: true, chapa_payments: false, public_marketplace: false });
  expect(response.headers.get("Cache-Control")).toContain("no-store");
  session.mockResolvedValue(null);
  expect((await clientRoute.GET()).status).toBe(401);
});
it("rolls back state if audit persistence fails and anonymizes a deleted audit actor", async () => {
  const { db } = database;
  await db.execute(sql`CREATE FUNCTION reject_flag_audit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit unavailable'; END $$`);
  await db.execute(sql`CREATE TRIGGER reject_flag_audit BEFORE INSERT ON feature_flag_changes FOR EACH ROW EXECUTE FUNCTION reject_flag_audit()`);
  try {
    await expect(changeFeatureFlag(change)).rejects.toThrow();
    expect((await db.select().from(featureFlags).where(eq(featureFlags.key, change.key)))[0]).toMatchObject({ enabled: false, version: 0 });
  } finally {
    await db.execute(sql`DROP TRIGGER reject_flag_audit ON feature_flag_changes`);
    await db.execute(sql`DROP FUNCTION reject_flag_audit()`);
  }
  await changeFeatureFlag(change);
  await db.delete(users).where(eq(users.id, "admin"));
  expect((await db.select().from(featureFlagChanges))[0].actorId).toBeNull();
});
