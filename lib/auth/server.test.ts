// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const synchronizeAuthProfile = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@/lib/people/service", () => ({ synchronizeAuthProfile }));

const connection = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("next/server", () => ({ connection }));

const cookieJar = vi.hoisted(() => ({ getAll: vi.fn((): { name: string; value?: string }[] => []) }));
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("next/headers", () => ({ cookies: async () => cookieJar, headers: async () => requestHeaders }));

const lookUpSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/session-lookup", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/auth/session-lookup")>()),
  lookUpSession,
}));

const isAccountShutOut = vi.hoisted(() => vi.fn<(userId: string) => Promise<boolean>>(async () => false));
vi.mock("@/lib/admin/ban-check", () => ({ isAccountShutOut }));

const getSession = vi.hoisted(() => vi.fn());
const createNeonAuth = vi.hoisted(() => vi.fn(() => ({ getSession })));
vi.mock("@neon/auth/next/server", () => ({ createNeonAuth }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  // A session cookie, so getSignedInUser asks Neon Auth; tests for signed-out visitors clear it.
  cookieJar.getAll.mockReturnValue([{ name: "__Secure-neon-auth.session_token", value: "token" }]);
  for (const name of [...requestHeaders.keys()]) requestHeaders.delete(name);
  vi.stubEnv("NEON_AUTH_BASE_URL", "https://ep-example.neonauth.aws.neon.tech/meda_app/auth");
  vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "a-cookie-secret-that-is-32-chars!");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getAuth", () => {
  it("creates Neon Auth once with the configured URL and cookie secret", async () => {
    const { getAuth } = await import("@/lib/auth/server");

    expect(getAuth()).toBe(getAuth());
    expect(createNeonAuth).toHaveBeenCalledOnce();
    expect(createNeonAuth).toHaveBeenCalledWith({
      baseUrl: "https://ep-example.neonauth.aws.neon.tech/meda_app/auth",
      cookies: { secret: "a-cookie-secret-that-is-32-chars!" },
    });
  });

  it("fails loudly when the auth settings are missing", async () => {
    vi.stubEnv("NEON_AUTH_BASE_URL", "");
    const { getAuth } = await import("@/lib/auth/server");

    expect(() => getAuth()).toThrow(/NEON_AUTH_BASE_URL is not set/);
  });
});

describe("getSignedInUser", () => {
  it("answers null without asking Neon Auth when there is no session cookie", async () => {
    cookieJar.getAll.mockReturnValue([{ name: "theme", value: "dark" }]);
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toBeNull();
    expect(getSession).not.toHaveBeenCalled();
    expect(lookUpSession).not.toHaveBeenCalled();
  });

  it("waits for a request, then returns the session's user", async () => {
    const user = { id: "u1", name: "Abebe Bikila", email: "abebe@example.com" };
    getSession.mockResolvedValue({ data: { session: {}, user }, error: null });
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toEqual(user);
    expect(synchronizeAuthProfile).toHaveBeenCalledWith(user);
    expect(connection.mock.invocationCallOrder[0]).toBeLessThan(getSession.mock.invocationCallOrder[0]);
  });

  it("treats a banned person as signed out, even with a cached session", async () => {
    const user = { id: "banned-1", name: "Fake Host", email: "fake@example.com" };
    getSession.mockResolvedValue({ data: { session: {}, user }, error: null });
    isAccountShutOut.mockResolvedValueOnce(true);
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toBeNull();
    expect(isAccountShutOut).toHaveBeenCalledWith("banned-1");
    expect(synchronizeAuthProfile).not.toHaveBeenCalled();
  });

  it("doesn't look for a ban when nobody is signed in", async () => {
    getSession.mockResolvedValue({ data: { session: null, user: null }, error: null });
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toBeNull();
    expect(isAccountShutOut).not.toHaveBeenCalled();
  });

  it("returns null when nobody is signed in", async () => {
    getSession.mockResolvedValue({ data: { session: null, user: null }, error: null });
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toBeNull();
  });

  it("asks Neon directly when this request just dropped the cached user", async () => {
    const fresh = {
      id: "u1",
      name: "New Name",
      email: "abebe@example.com",
      createdAt: "2026-01-01",
    };
    cookieJar.getAll.mockReturnValue([
      { name: "__Secure-neon-auth.session_token", value: "tok" },
      { name: "__Secure-neon-auth.local.session_data", value: "" },
    ]);
    requestHeaders.set("cookie", "__Secure-neon-auth.session_token=tok");
    requestHeaders.set("origin", "https://meda.example");
    lookUpSession.mockResolvedValue({ user: fresh, impersonatedBy: null });
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toEqual(fresh);
    expect(getSession).not.toHaveBeenCalled();
    expect(lookUpSession).toHaveBeenCalledWith({
      baseUrl: "https://ep-example.neonauth.aws.neon.tech/meda_app/auth",
      cookieHeader: "__Secure-neon-auth.session_token=tok",
      origin: "https://meda.example",
    });
  });

  it("falls back to Neon directly when the SDK tries to set cookies during a render", async () => {
    getSession.mockRejectedValue(
      new Error("Cookies can only be modified in a Server Action or Route Handler. Read more: ..."),
    );
    requestHeaders.set("cookie", "__Secure-neon-auth.session_token=dead");
    requestHeaders.set("referer", "https://meda.example/auth/sign-in?x=1");
    lookUpSession.mockResolvedValue(null);
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toBeNull();
    expect(lookUpSession).toHaveBeenCalledWith(expect.objectContaining({ origin: "https://meda.example" }));
  });

  it("passes on any other session error", async () => {
    getSession.mockRejectedValue(new Error("Neon Auth is down"));
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).rejects.toThrow("Neon Auth is down");
    expect(lookUpSession).not.toHaveBeenCalled();
  });
});

describe("getSignedInSession", () => {
  it("says which admin is viewing Meda as the person (issue #80)", async () => {
    const user = { id: "u1", name: "Abebe Bikila", email: "abebe@example.com" };
    getSession.mockResolvedValue({ data: { session: { impersonatedBy: "admin-1" }, user }, error: null });
    const { getSignedInSession } = await import("@/lib/auth/server");
    await expect(getSignedInSession()).resolves.toEqual({ user, impersonatedBy: "admin-1" });

    getSession.mockResolvedValue({ data: { session: {}, user }, error: null });
    await expect(getSignedInSession()).resolves.toEqual({ user, impersonatedBy: null });
  });
});

describe("hasSessionCookie", () => {
  it("sees Neon Auth's session cookie", async () => {
    cookieJar.getAll.mockReturnValue([{ name: "theme" }, { name: "__Secure-neon-auth.session_token" }]);
    const { hasSessionCookie } = await import("@/lib/auth/server");

    await expect(hasSessionCookie()).resolves.toBe(true);
  });

  it("ignores other cookies", async () => {
    cookieJar.getAll.mockReturnValue([{ name: "theme" }, { name: "__Secure-neon-auth.local.session_data" }]);
    const { hasSessionCookie } = await import("@/lib/auth/server");

    await expect(hasSessionCookie()).resolves.toBe(false);
  });
});
