// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = { getAll: vi.fn(), set: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => jar }));

const { forgetCachedSession, forgetSession } = await import("@/lib/auth/session-cache");

describe("forgetCachedSession", () => {
  beforeEach(() => {
    jar.set.mockClear();
  });

  it("expires the cached user but keeps the session token", async () => {
    jar.getAll.mockReturnValue([
      { name: "__Secure-neon-auth.session_token", value: "token" },
      { name: "__Secure-neon-auth.local.session_data", value: "cached" },
      { name: "theme", value: "dark" },
    ]);

    await forgetCachedSession();

    expect(jar.set).toHaveBeenCalledTimes(1);
    expect(jar.set).toHaveBeenCalledWith(
      "__Secure-neon-auth.local.session_data",
      "",
      expect.objectContaining({ maxAge: 0, path: "/", secure: true }),
    );
  });

  it("does nothing when there is no cached user", async () => {
    jar.getAll.mockReturnValue([]);
    await forgetCachedSession();
    expect(jar.set).not.toHaveBeenCalled();
  });
});

describe("forgetSession", () => {
  beforeEach(() => {
    jar.set.mockClear();
  });

  it("expires every Neon Auth cookie and leaves the rest", async () => {
    jar.getAll.mockReturnValue([
      { name: "__Secure-neon-auth.session_token", value: "token" },
      { name: "__Secure-neon-auth.local.session_data", value: "cached" },
      { name: "theme", value: "dark" },
    ]);

    await forgetSession();

    expect(jar.set.mock.calls.map(([name]) => name)).toEqual([
      "__Secure-neon-auth.session_token",
      "__Secure-neon-auth.local.session_data",
    ]);
    expect(jar.set).toHaveBeenCalledWith("__Secure-neon-auth.session_token", "", expect.objectContaining({ maxAge: 0 }));
  });
});
