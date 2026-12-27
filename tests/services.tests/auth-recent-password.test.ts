// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { sessions } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

let db: Database;
let close: () => Promise<void>;
const getSignedInSession = vi.fn();
const confirmPassword = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/auth/server", () => ({ getSignedInSession }));
vi.mock("@/lib/auth/account-settings", () => ({ confirmPassword }));

const { confirmRecentPassword, hasRecentPassword, isPasswordRecent } = await import("@/lib/auth/recent-password");

const NOW = new Date("2026-12-23T10:00:00Z");
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60 * 1000);
const session = { id: "s-1", user: { id: "admin", name: "Admin", email: "admin@example.com", createdAt: NOW }, impersonatedBy: null, passwordTypedAt: minutesAgo(60) };

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "admin");
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  vi.clearAllMocks();
  await db.delete(sessions);
  await db.insert(sessions).values(["s-1", "s-2"].map((id) => ({ id, token: id, userId: "admin", expiresAt: new Date("2027-01-01T00:00:00Z") })));
});

describe("a recently typed password (MED-45)", () => {
  it("counts for 15 minutes, and never while viewing as someone", () => {
    expect(isPasswordRecent({ passwordTypedAt: minutesAgo(14), impersonatedBy: null }, NOW)).toBe(true);
    expect(isPasswordRecent({ passwordTypedAt: minutesAgo(15), impersonatedBy: null }, NOW)).toBe(false);
    expect(isPasswordRecent({ passwordTypedAt: NOW, impersonatedBy: "admin" }, NOW)).toBe(false);
  });

  it("is read from the visitor's session, and nobody signed in has one", async () => {
    getSignedInSession.mockResolvedValue({ ...session, passwordTypedAt: minutesAgo(1) });
    expect(await hasRecentPassword(NOW)).toBe(true);
    getSignedInSession.mockResolvedValue(session);
    expect(await hasRecentPassword(NOW)).toBe(false);
    getSignedInSession.mockResolvedValue(null);
    expect(await hasRecentPassword(NOW)).toBe(false);
  });

  it("is remembered for this session only, and only when it was right", async () => {
    const typedAt = async () => Object.fromEntries((await db.select().from(sessions)).map((row) => [row.id, row.passwordConfirmedAt]));
    confirmPassword.mockResolvedValue({ ok: false, code: "INVALID_PASSWORD" });
    expect(await confirmRecentPassword(session, "wrong", NOW)).toMatchObject({ ok: false });
    expect(await typedAt()).toEqual({ "s-1": null, "s-2": null });

    confirmPassword.mockResolvedValue({ ok: true });
    expect(await confirmRecentPassword(session, "secret", NOW)).toMatchObject({ ok: true });
    expect(confirmPassword).toHaveBeenLastCalledWith(session.user, "secret");
    expect(await typedAt()).toEqual({ "s-1": NOW, "s-2": null });
  });

  it("can't be confirmed for someone an admin is viewing Meda as", async () => {
    await expect(confirmRecentPassword({ ...session, impersonatedBy: "admin" }, "secret", NOW)).rejects.toThrow("viewing as someone");
    expect(confirmPassword).not.toHaveBeenCalled();
  });
});
