// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { lookUpSession, sessionTokenCookies } from "@/lib/auth/session-lookup";

const baseUrl = "https://ep-example.neonauth.aws.neon.tech/meda_app/auth";
const cookieHeader = "theme=dark; __Secure-neon-auth.session_token=tok; __Secure-neon-auth.local.session_data=old";
const user = {
  id: "u1",
  name: "Abebe Bikila",
  email: "abebe@example.com",
  createdAt: "2026-01-01T00:00:00.000Z",
};

function respond(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch &
    ReturnType<typeof vi.fn>;
}

describe("sessionTokenCookies", () => {
  it("keeps only the session token", () => {
    expect(sessionTokenCookies(cookieHeader)).toBe("__Secure-neon-auth.session_token=tok");
  });

  it("is empty when there is no session token", () => {
    expect(sessionTokenCookies("theme=dark")).toBe("");
  });
});

describe("lookUpSession", () => {
  it("asks Neon for the fresh session with only the token, skipping the cache", async () => {
    const fetchImpl = respond(200, { session: {}, user });

    await expect(lookUpSession({ baseUrl, cookieHeader, origin: "https://meda.example" }, fetchImpl)).resolves.toEqual({
      user,
      impersonatedBy: null,
    });

    const [url, init] = fetchImpl.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe(`${baseUrl}/get-session?disableCookieCache=true`);
    expect(init.cache).toBe("no-store");
    expect(init.headers).toEqual({
      Cookie: "__Secure-neon-auth.session_token=tok",
      Origin: "https://meda.example",
      "x-neon-auth-proxy": "nextjs",
    });
  });

  it("passes on which admin is viewing as the person (issue #80)", async () => {
    const fetchImpl = respond(200, { session: { impersonatedBy: "admin-1" }, user });
    await expect(lookUpSession({ baseUrl, cookieHeader, origin: "" }, fetchImpl)).resolves.toEqual({ user, impersonatedBy: "admin-1" });
  });

  it("returns null without calling Neon when there is no session token", async () => {
    const fetchImpl = respond(200, { user });
    await expect(lookUpSession({ baseUrl, cookieHeader: "theme=dark", origin: "" }, fetchImpl)).resolves.toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("returns null when Neon has no session for the token", async () => {
    await expect(lookUpSession({ baseUrl, cookieHeader, origin: "" }, respond(200, null))).resolves.toBeNull();
    await expect(lookUpSession({ baseUrl, cookieHeader, origin: "" }, respond(401, {}))).resolves.toBeNull();
  });

  it("throws when Neon fails, so the error gets reported", async () => {
    await expect(lookUpSession({ baseUrl, cookieHeader, origin: "" }, respond(500, {}))).rejects.toThrow(/HTTP 500/);
  });

  it("throws on a broken response instead of treating it as signed out", async () => {
    const fetchImpl = vi.fn(async () => new Response("{not json", { status: 200 })) as unknown as typeof fetch;
    await expect(lookUpSession({ baseUrl, cookieHeader, origin: "" }, fetchImpl)).rejects.toThrow();
  });
});
