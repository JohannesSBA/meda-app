// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const connection = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("next/server", () => ({ connection }));

const cookieJar = vi.hoisted(() => ({ getAll: vi.fn((): { name: string }[] => []) }));
vi.mock("next/headers", () => ({ cookies: async () => cookieJar }));

const getSession = vi.hoisted(() => vi.fn());
const createNeonAuth = vi.hoisted(() => vi.fn(() => ({ getSession })));
vi.mock("@neon/auth/next/server", () => ({ createNeonAuth }));

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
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
  it("waits for a request, then returns the session's user", async () => {
    const user = { id: "u1", name: "Abebe Bikila", email: "abebe@example.com" };
    getSession.mockResolvedValue({ data: { session: {}, user }, error: null });
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toEqual(user);
    expect(connection.mock.invocationCallOrder[0]).toBeLessThan(getSession.mock.invocationCallOrder[0]);
  });

  it("returns null when nobody is signed in", async () => {
    getSession.mockResolvedValue({ data: { session: null, user: null }, error: null });
    const { getSignedInUser } = await import("@/lib/auth/server");

    await expect(getSignedInUser()).resolves.toBeNull();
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
