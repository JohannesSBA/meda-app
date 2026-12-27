// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { totpCode } from "@/tests/support/test-totp";
import { accounts, organizationMembers, organizations, sessions, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";

// The real Better Auth, database and cookies, as in a Server Action.
let test: Awaited<ReturnType<typeof createTestDb>>;
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {}, after: vi.fn() }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ cookie: [...jar].map(([name, value]) => `${name}=${encodeURIComponent(value)}`).join("; ") }),
  cookies: async () => ({
    getAll: () => [...jar].map(([name, value]) => ({ name, value })),
  }),
}));
// Better Auth's own plugin loads Next's cookies where a test can't fake them, so this one fills the jar.
vi.mock("better-auth/next-js", async () => {
  const [{ createAuthMiddleware }, { parseSetCookieHeader }] = await Promise.all([import("better-auth/api"), import("better-auth/cookies")]);
  const handler = createAuthMiddleware(async ({ context: { responseHeaders } }) => {
    for (const [name, { value, "max-age": maxAge }] of parseSetCookieHeader(responseHeaders?.get("set-cookie") ?? "")) {
      if (maxAge === 0) jar.delete(name);
      else jar.set(name, value);
    }
  });
  return { nextCookies: () => ({ id: "next-cookies", hooks: { after: [{ matcher: () => true, handler }] } }) };
});
vi.mock("@/lib/db/client", () => ({ getDb: () => test.db }));
const checkLimit = vi.hoisted(() => vi.fn());
vi.mock("@/lib/limits/service", () => ({ checkLimit }));

const { getAuth, getSignedInSession } = await import("@/lib/auth/server");
const { confirmSecondStep, loadSecondStep, passSecondStep, renewBackupCodes, startSecondStep, turnOffSecondStep } = await import("@/lib/auth/second-step");
const { hashPassword } = await import("better-auth/crypto");

const PASSWORD = "marathon1960";
const user = { id: "hana", name: "Hana", email: "hana@example.com", image: null, createdAt: new Date("2026-01-01T00:00:00Z") };
const later = new Date(Date.now() + 60 * 60_000);

beforeAll(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "a-secret-that-is-32-characters-long!");
  vi.stubEnv("APP_URL", "https://meda.example");
  test = await createTestDb();
});
afterAll(() => test.close());
beforeEach(async () => {
  jar.clear();
  checkLimit.mockReset().mockResolvedValue({ ok: true });
  await test.db.delete(users);
  await test.db.insert(users).values([{ id: user.id, name: user.name, email: user.email, emailVerified: true, role: "admin" }, { id: "guest", name: "Guest", email: "guest@example.com" }]);
  await test.db.insert(accounts).values({ id: "a", userId: user.id, providerId: "credential", accountId: user.id, password: await hashPassword(PASSWORD) });
});

const signIn = async () => getAuth().api.signInEmail({ body: { email: user.email, password: PASSWORD } });

/** Signs in on this browser and turns the second step on. */
async function setUp() {
  await signIn();
  const started = await startSecondStep(user, PASSWORD);
  if (!started.ok) throw new Error("Expected it to start");
  const confirmed = await confirmSecondStep(user, totpCode(started.data.key));
  expect(confirmed.ok).toBe(true);
  return started.data;
}

describe("the second step (MED-44)", () => {
  it("keeps this browser signed in when it's turned on, and ends every other sign-in and view", async () => {
    await test.db.insert(sessions).values([
      { id: "thief", token: "thief", userId: user.id, expiresAt: later },
      { id: "view", token: "view", userId: "guest", impersonatedBy: user.id, expiresAt: later },
      { id: "guest", token: "guest", userId: "guest", expiresAt: later },
    ]);
    const { appLink, qrSvg, backupCodes } = await setUp();
    expect(appLink).toMatch(/^otpauth:\/\/totp\/Meda/);
    expect(qrSvg).toContain("<svg");
    expect(backupCodes).toHaveLength(10);
    const current = await getSignedInSession();
    expect(current?.user.id).toBe(user.id);
    expect((await test.db.select().from(sessions)).map(({ id }) => id).sort()).toEqual([current?.id, "guest"].sort());
  });

  it("asks for a code at the next sign-in, and takes the app's or a backup code", async () => {
    const { key, backupCodes } = await setUp();
    for (const code of [{ kind: "app", value: totpCode(key) }, { kind: "backup", value: backupCodes[0] }] as const) {
      jar.clear();
      await signIn();
      expect(await getSignedInSession()).toBeNull();
      expect(await passSecondStep(code)).toMatchObject({ ok: true, data: { user: { email: user.email } } });
      expect((await getSignedInSession())?.user.id).toBe(user.id);
    }
  });

  it("swaps the backup codes and turns off only with the password", async () => {
    const { backupCodes } = await setUp();
    expect(await renewBackupCodes(user, "wrong")).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    expect(await turnOffSecondStep(user, "wrong")).toMatchObject({ ok: false, code: "INVALID_PASSWORD" });
    const renewed = await renewBackupCodes(user, PASSWORD);
    expect(renewed.ok && renewed.data).toHaveLength(10);
    jar.clear();
    await signIn();
    expect(await passSecondStep({ kind: "backup", value: backupCodes[0] })).toMatchObject({ ok: false, code: "INVALID_BACKUP_CODE" });
    expect(await passSecondStep({ kind: "backup", value: renewed.ok ? renewed.data[0] : "" })).toMatchObject({ ok: true });
    expect(await turnOffSecondStep(user, PASSWORD)).toMatchObject({ ok: true });
    expect(await loadSecondStep(user.id)).toMatchObject({ isOn: false });
  });

  it("checks nothing after too many tries", async () => {
    await signIn();
    const over = { ok: false, waitMinutes: 7 };
    checkLimit.mockResolvedValue(over);
    const answers = [startSecondStep(user, PASSWORD), confirmSecondStep(user, "123456"), turnOffSecondStep(user, PASSWORD), renewBackupCodes(user, PASSWORD), passSecondStep({ kind: "app", value: "123456" })];
    expect(await Promise.all(answers)).toEqual(answers.map(() => over));
  });

  it("is required for admins, offered to a partner's owner, and not offered to anyone else", async () => {
    expect(await loadSecondStep(user.id)).toEqual({ isOn: false, use: "required" });
    expect(await loadSecondStep("guest")).toEqual({ isOn: false, use: "not-offered" });
    const [{ id: organizationId }] = await test.db.insert(organizations).values({ name: "Arena", dealAmountSantim: 1, dealPeriod: "month" }).returning({ id: organizations.id });
    await test.db.insert(organizationMembers).values({ userId: "guest", organizationId, role: "owner" });
    expect((await loadSecondStep("guest")).use).toBe("offered");
    await test.db.update(organizationMembers).set({ role: "manager" }).where(eq(organizationMembers.userId, "guest"));
    expect((await loadSecondStep("guest")).use).toBe("not-offered");
  });
});
