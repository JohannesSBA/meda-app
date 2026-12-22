// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { setAdmin } from "@/lib/admin/grant";
import { hasAdminAccess } from "@/lib/admin/queries";
import type { Database } from "@/lib/db/client";
import { users } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { isAdmin } = await import("@/lib/admin/access");
const NOW = new Date("2026-12-22T12:00:00Z");

describe("admin rights", () => {
  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(users);
    await db.insert(users).values([
      { id: "hana", name: "Hana", email: "hana@example.com", emailVerified: true },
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
