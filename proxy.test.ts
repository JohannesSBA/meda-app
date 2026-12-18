// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it, vi } from "vitest";

// Neon Auth's middleware is faked: it either lets the request through or redirects to sign in.
const neonMiddleware = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({
  getAuth: () => ({ middleware: () => neonMiddleware }),
  SIGN_IN_PATH: "/auth/sign-in",
  SIGN_UP_PATH: "/auth/sign-up",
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

  it("runs on sign-in and sign-up, to remember where to return", () => {
    expect(matches("/auth/sign-in")).toBe(true);
    expect(matches("/auth/sign-up")).toBe(true);
    expect(matches("/auth/verify-email")).toBe(false);
  });

  it.each([...Object.values(PUBLIC_ROUTES), ...LEGAL_PATHS, "/events?q=bole"])("leaves %s public", (path) => {
    expect(matches(path)).toBe(false);
  });
});

describe("proxy return path", () => {
  const origin = "https://meda.test";
  const request = (path: string, cookie?: string) =>
    new NextRequest(`${origin}${path}`, cookie ? { headers: { cookie } } : undefined);

  it("sends a signed-out visitor to sign in with the page they asked for", async () => {
    neonMiddleware.mockImplementation(async () => {
      const redirect = NextResponse.redirect(`${origin}/auth/sign-in?page=2`);
      redirect.cookies.set("old-session", "", { maxAge: 0 });
      return redirect;
    });

    const response = await proxy(request("/my-events?page=2"));

    const location = new URL(response.headers.get("location") ?? "");
    expect(location.pathname).toBe("/auth/sign-in");
    expect([...location.searchParams]).toEqual([["next", "/my-events?page=2"]]);
    const cookies = response.headers.getSetCookie().join("\n");
    expect(cookies).toContain("meda-return-to=%2Fmy-events%3Fpage%3D2");
    expect(cookies).toContain("old-session=");
  });

  it("passes signed-in visitors through untouched", async () => {
    const through = NextResponse.next();
    neonMiddleware.mockResolvedValue(through);
    expect(await proxy(request("/my-events"))).toBe(through);
  });

  it("remembers a safe ?next= on the sign-in page, and leaves the cookie alone otherwise", async () => {
    neonMiddleware.mockClear();
    const remembered = await proxy(request("/auth/sign-in?next=%2Fevents%2Fabc"));
    expect(remembered.headers.getSetCookie().join()).toContain("meda-return-to=%2Fevents%2Fabc");

    // A prefetch of the sign-up link, or a link from another site, mustn't lose or replace it.
    const plain = await proxy(request("/auth/sign-up", "meda-return-to=%2Fevents%2Fabc"));
    const unsafe = await proxy(request("/auth/sign-up?next=https%3A%2F%2Fevil.example", "meda-return-to=%2Fevents%2Fabc"));
    expect(plain.headers.getSetCookie()).toEqual([]);
    expect(unsafe.headers.getSetCookie()).toEqual([]);
    expect(neonMiddleware).not.toHaveBeenCalled();
  });
});
