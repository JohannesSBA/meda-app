// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({
  getAuth: () => ({ api: { getSession } }),
  SIGN_IN_PATH: "/auth/sign-in",
}));

const { config, default: proxy } = await import("@/proxy");
import { ADMIN_ROUTES, checkInPath, eventPath, LEGAL_PATHS, managePath, paymentReturnPath, PUBLIC_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("proxy matcher", () => {
  it.each(Object.values(SIGNED_IN_ROUTES))("asks for an account on %s and the pages under it", (path) => {
    expect(matches(path)).toBe(true);
    expect(matches(`${path}/anything`)).toBe(true);
  });

  it("asks for an account on an event's check-in and manage screens, but not on the event page", () => {
    expect(matches(checkInPath("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab"))).toBe(true);
    expect(matches(managePath("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab"))).toBe(true);
    expect(matches(eventPath("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab"))).toBe(false);
    expect(matches(paymentReturnPath("meda-abc"))).toBe(false);
  });

  it.each(Object.values(ADMIN_ROUTES))("leaves admin screen %s to its own 404, never a sign-in page", (path) => {
    expect(matches(path)).toBe(false);
  });

  it.each([...Object.values(PUBLIC_ROUTES), ...LEGAL_PATHS, "/events?q=bole", "/auth/sign-in", "/auth/sign-up"])("leaves %s public", (path) => {
    expect(matches(path)).toBe(false);
  });
});

describe("proxy return path", () => {
  const origin = "https://meda.test";
  const request = (path: string, cookie?: string) =>
    new NextRequest(`${origin}${path}`, cookie ? { headers: { cookie } } : undefined);

  it("sends a signed-out visitor to sign in with the page they asked for, and clears the ended session's cookie", async () => {
    getSession.mockResolvedValue({ response: null, headers: new Headers({ "set-cookie": "meda.session_token=; Max-Age=0" }) });

    const response = await proxy(request("/my-events?page=2"));

    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/auth/sign-in");
    expect([...location.searchParams]).toEqual([["next", "/my-events?page=2"]]);
    // Only the ended session's: a link loaded ahead of time looks like a visit, so the page isn't remembered here.
    expect(response.headers.getSetCookie()).toEqual(["meda.session_token=; Max-Age=0"]);
  });

  it("leaves the cookie alone when a link loaded in the background still had an ended session", async () => {
    getSession.mockResolvedValue({ response: null, headers: new Headers({ "set-cookie": "meda.session_token=; Max-Age=0" }) });
    const response = await proxy(new NextRequest(`${origin}/events/new`, { headers: { "sec-fetch-dest": "empty" } }));
    expect(new URL(response.headers.get("location") ?? "").pathname).toBe("/auth/sign-in");
    expect(response.headers.getSetCookie()).toEqual([]);
  });

  it("lets signed-in visitors through, with their renewed cookie", async () => {
    getSession.mockResolvedValue({ response: { user: {} }, headers: new Headers({ "set-cookie": "meda.session_token=abc; Max-Age=604800" }) });
    const incoming = request("/my-events", "meda.session_token=abc");
    const response = await proxy(incoming);
    expect(response.headers.get("location")).toBeNull();
    expect(response.headers.getSetCookie()).toEqual(["meda.session_token=abc; Max-Age=604800"]);
    expect(getSession).toHaveBeenCalledWith({ headers: incoming.headers, returnHeaders: true });
  });
});
