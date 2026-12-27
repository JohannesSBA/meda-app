// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetSecondStep, setAdmin } from "@/lib/admin/grant";
import { hasAdminAccess } from "@/lib/admin/queries";
import type { Database } from "@/lib/db/client";
import { securityEvents, sessions, twoFactors, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { isAdmin, isAdminAccount } = await import("@/lib/admin/access");
const NOW = new Date("2026-12-22T12:00:00Z");

describe("admin rights", () => {
  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(users);
    await db.insert(users).values([
      { id: "hana", name: "Hana", email: "hana@example.com", emailVerified: true, twoFactorEnabled: true },
      { id: "new", name: "New", email: "new@example.com" },
    ]);
  });
  afterAll(() => close());

  it("gives nobody admin rights by default", async () => {
    expect(await isAdmin("hana")).toBe(false);
    expect(await isAdmin("missing")).toBe(false);
    expect(await isAdmin(null)).toBe(false);
    expect(await hasAdminAccess(db, undefined)).toBe(false);
  });

  it("reads grants and removals on each decision", async () => {
    expect(await setAdmin(db, { email: " Hana@Example.com ", admin: true, now: NOW })).toEqual({ ok: true });
    expect(await isAdmin("hana")).toBe(true);
    expect(await setAdmin(db, { email: "hana@example.com", admin: false, now: NOW })).toEqual({ ok: true });
    expect(await isAdmin("hana")).toBe(false);
  });

  it("gives an admin no rights before the second step is on, but still protects the account (MED-44)", async () => {
    await setAdmin(db, { email: "hana@example.com", admin: true, now: NOW });
    await db.update(users).set({ twoFactorEnabled: false });
    expect([await isAdmin("hana"), await isAdminAccount("hana")]).toEqual([false, true]);
    expect(await isAdminAccount("new")).toBe(false);
  });

  it("lets someone who lost their app and backup codes start again, signed out everywhere (MED-44)", async () => {
    const session = { userId: "hana", expiresAt: new Date("2027-01-01T00:00:00Z") };
    await db.insert(sessions).values([{ ...session, id: "own", token: "own" }, { ...session, id: "view", token: "view", userId: "new", impersonatedBy: "hana" }, { ...session, id: "other", token: "other", userId: "new" }]);
    await db.insert(twoFactors).values({ id: "tf", userId: "hana", secret: "s", backupCodes: "c", verified: true });
    await setAdmin(db, { email: "hana@example.com", admin: true, now: NOW });
    expect(await resetSecondStep(db, { email: "nobody@example.com", now: NOW })).toEqual({ ok: false, reason: "no-account" });
    expect(await resetSecondStep(db, { email: " Hana@Example.com ", now: NOW })).toEqual({ ok: true });
    expect([await isAdmin("hana"), await isAdminAccount("hana")]).toEqual([false, true]);
    expect(await db.select().from(twoFactors)).toEqual([]);
    expect(await db.select({ kind: securityEvents.kind, userId: securityEvents.userId }).from(securityEvents)).toEqual([{ kind: "second-step-reset", userId: "hana" }]);
    expect((await db.select().from(sessions)).map(({ id }) => id)).toEqual(["other"]);
  });

  it("refuses an unknown email, and one nobody confirmed", async () => {
    expect(await setAdmin(db, { email: "nobody@example.com", admin: true, now: NOW })).toEqual({ ok: false, reason: "no-account" });
    expect(await setAdmin(db, { email: "new@example.com", admin: true, now: NOW })).toEqual({ ok: false, reason: "unconfirmed" });
    expect(await isAdmin("new")).toBe(false);
  });

  it("holds only roles Meda knows", async () => {
    await expect(db.insert(users).values({ id: "x", name: "X", email: "x@example.com", role: "owner" as "admin" })).rejects.toThrow();
  });

  it("refuses everyone when the database can't be read", async () => {
    const broken = vi.spyOn(db, "select").mockImplementationOnce(() => {
      throw new Error("unavailable");
    });
    try {
      await expect(isAdmin("hana")).rejects.toThrow("unavailable");
    } finally {
      broken.mockRestore();
    }
  });
});
