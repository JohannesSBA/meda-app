// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const connection = vi.hoisted(() => vi.fn(async () => {}));
const after = vi.hoisted(() => vi.fn());
vi.mock("next/server", () => ({ connection, after }));
const noteSeen = vi.hoisted(() => vi.fn());
vi.mock("@/lib/devices/queries", async (original) => ({ ...(await original<typeof import("@/lib/devices/queries")>()), noteSeen }));
const cookieJar = vi.hoisted(() => ({ getAll: vi.fn((): { name: string; value?: string }[] => []) }));
vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));
const isBanned = vi.hoisted(() => vi.fn(async () => false));
vi.mock("@/lib/admin/queries", () => ({ isBanned }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
const getSession = vi.hoisted(() => vi.fn());
const createAuth = vi.hoisted(() => vi.fn(() => ({ api: { getSession } })));
vi.mock("@/lib/auth/create-auth", () => ({ COOKIE_PREFIX: "meda", CODE_MINUTES: 5, createAuth }));

const { getAuth, getSignedInSession, getSignedInUser, hasSessionCookie } = await import("@/lib/auth/server");

const user = { id: "u1", name: "Abebe Bikila", email: "abebe@example.com", createdAt: new Date("2026-01-01") };

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("BETTER_AUTH_SECRET", "a-secret-that-is-32-characters-long!");
  vi.stubEnv("APP_URL", "https://meda.example");
  cookieJar.getAll.mockReturnValue([{ name: "__Secure-meda.session_token", value: "token.sign+/=" }]);
  getSession.mockResolvedValue({ session: {}, user });
});

describe("getAuth", () => {
  it("is created once, on first use, with the configured address and secret", () => {
    expect(createAuth).not.toHaveBeenCalled();
    expect(getAuth()).toBe(getAuth());
    expect(createAuth).toHaveBeenCalledOnce();
    expect(createAuth).toHaveBeenCalledWith(expect.objectContaining({ db: "db", config: { appUrl: "https://meda.example", secret: "a-secret-that-is-32-characters-long!" } }));
  });
});

describe("getSignedInUser", () => {
  it("answers null without a query when there is no session cookie", async () => {
    cookieJar.getAll.mockReturnValue([{ name: "theme" }, { name: "meda-return-to" }]);
    await expect(getSignedInUser()).resolves.toBeNull();
    expect(getSession).not.toHaveBeenCalled();
  });

  it("waits for a request, then looks the session up without renewing it", async () => {
    await expect(getSignedInUser()).resolves.toEqual(user);
    const [{ headers, query }] = getSession.mock.calls[0];
    // From the cookie jar, which holds a cookie this same request just replaced.
    expect(headers.get("cookie")).toBe("__Secure-meda.session_token=token.sign%2B%2F%3D");
    expect(query).toEqual({ disableRefresh: true });
    expect(connection.mock.invocationCallOrder[0]).toBeLessThan(getSession.mock.invocationCallOrder[0]);
  });

  it("answers null when the session has ended", async () => {
    getSession.mockResolvedValue(null);
    await expect(getSignedInUser()).resolves.toBeNull();
    expect(isBanned).not.toHaveBeenCalled();
  });

  it("treats a banned person as signed out", async () => {
    isBanned.mockResolvedValueOnce(true);
    await expect(getSignedInUser()).resolves.toBeNull();
    expect(isBanned).toHaveBeenCalledWith("db", "u1");
  });

  it("passes on a failure to look the session up", async () => {
    getSession.mockRejectedValue(new Error("database down"));
    await expect(getSignedInUser()).rejects.toThrow("database down");
  });
});

describe("getSignedInSession", () => {
  it("says which admin is viewing Meda as the person (issue #80)", async () => {
    const signedInAt = new Date("2026-12-23T08:00:00Z");
    getSession.mockResolvedValue({ session: { id: "s-1", createdAt: signedInAt, impersonatedBy: "admin-1" }, user });
    await expect(getSignedInSession()).resolves.toEqual({ id: "s-1", user, impersonatedBy: "admin-1", passwordTypedAt: signedInAt });
    getSession.mockResolvedValue({ session: { id: "s-1", createdAt: signedInAt }, user });
    await expect(getSignedInSession()).resolves.toMatchObject({ user, impersonatedBy: null });
  });

  it("says when the password was last typed: at sign-in, or confirmed since (MED-45)", async () => {
    const signedInAt = new Date("2026-12-23T08:00:00Z");
    const confirmedAt = new Date("2026-12-23T09:00:00Z");
    getSession.mockResolvedValue({ session: { id: "s-1", createdAt: signedInAt, passwordConfirmedAt: confirmedAt }, user });
    await expect(getSignedInSession()).resolves.toMatchObject({ passwordTypedAt: confirmedAt });
  });
});

describe("noting that a device is in use (MED-43)", () => {
  const seen = (minutesAgo: number, more = {}) => getSession.mockResolvedValue({ session: { id: "s-1", createdAt: new Date(), lastSeenAt: new Date(Date.now() - minutesAgo * 60_000), ...more }, user });

  it("happens after the answer, once the last note is old", async () => {
    seen(1);
    await getSignedInSession();
    expect(after).not.toHaveBeenCalled();
    seen(60);
    await getSignedInSession();
    await after.mock.calls[0][0]();
    expect(noteSeen).toHaveBeenCalledWith("db", { sessionId: "s-1", now: expect.any(Date) });
  });

  it("skips an admin viewing Meda as them", async () => {
    seen(60, { impersonatedBy: "admin-1" });
    await getSignedInSession();
    expect(after).not.toHaveBeenCalled();
  });
});

describe("hasSessionCookie", () => {
  it.each(["meda.session_token", "__Secure-meda.session_token"])("sees %s", async (name) => {
    cookieJar.getAll.mockReturnValue([{ name: "theme" }, { name }]);
    await expect(hasSessionCookie()).resolves.toBe(true);
  });
});
