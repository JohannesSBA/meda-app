// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const getSession = vi.hoisted(() => vi.fn());
const recordRefusal = vi.hoisted(() => vi.fn());
vi.mock("@/lib/security-log/service", () => ({ recordRefusal }));
vi.mock("@/lib/auth/server", () => ({
  getAuth: () => ({ api: { getSession } }),
  SIGN_IN_PATH: "/auth/sign-in",
}));

const featureEnabled = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/feature-flags/service", () => ({ featureEnabled }));

const { config, default: proxy } = await import("@/proxy");
import { ADMIN_ROUTES, checkInPath, eventPath, LEGAL_PATHS, managePath, paymentReturnPath, PUBLIC_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("proxy matcher", () => {
  it.each(Object.values(SIGNED_IN_ROUTES))("asks for an account on %s and the pages under it", (path) => {
    expect(matches(path)).toBe(true);
    expect(matches(`${path}/anything`)).toBe(true);
  });

  it("asks for an account on an event's check-in and manage screens", () => {
    expect(matches(checkInPath("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab"))).toBe(true);
    expect(matches(managePath("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab"))).toBe(true);
    expect(matches(paymentReturnPath("meda-abc"))).toBe(false);
  });

  it.each(Object.values(ADMIN_ROUTES))("leaves admin screen %s to its own 404, never a sign-in page", (path) => {
    expect(matches(path)).toBe(false);
  });

  it.each([...Object.values(PUBLIC_ROUTES), ...LEGAL_PATHS, "/events?q=bole", eventPath("3f2b8c1e-9d4a-4b6e-8f00-1234567890ab"), "/people/abc", "/auth/sign-in", "/auth/sign-up", "/auth/second-step"])("leaves %s public", async (path) => {
    if (matches(path)) expect((await proxy(new NextRequest(`https://meda.test${path}`))).headers.get("location")).toBeNull();
    expect(getSession).not.toHaveBeenCalled();
  });
});

describe("the landing page while the public side is off (MED-59)", () => {
  it("sends everyone to sign in, and stays limited", async () => {
    expect(matches("/")).toBe(true);
    featureEnabled.mockResolvedValue(false);
    const response = await proxy(new NextRequest("https://meda.test/"));
    expect(featureEnabled).toHaveBeenCalledWith("public_marketplace");
    expect(response.headers.get("location")).toBe("https://meda.test/auth/sign-in");
    // Only the landing page: the others answer for themselves.
    expect((await proxy(new NextRequest("https://meda.test/events"))).headers.get("location")).toBeNull();
    featureEnabled.mockResolvedValue(true);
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

describe("limits on public pages (MED-41)", () => {
  const ask = (path: string, address: string, headers: Record<string, string> = {}) => proxy(new NextRequest(`https://meda.test${path}`, { headers: { "x-forwarded-for": `1.2.3.4, ${address}`, ...headers } }));
  async function allowed(times: number, path: string, address: string, headers?: Record<string, string>): Promise<number> {
    let count = 0;
    for (let index = 0; index < times; index += 1) if ((await ask(path, address, headers)).status !== 429) count += 1;
    return count;
  }

  it.each([
    ["/api/events/in-area?bbox=1,2,3,4", 120],
    ["/api/events/search?q=run", 300],
    ["/api/payments/chapa/callback?trx_ref=x", 60],
    ["/events", 300],
    ["/people/abc", 300],
  ])("answers 429 for %s after %i in a minute from one address", async (path, most) => {
    recordRefusal.mockClear();
    expect(matches(path)).toBe(true);
    const address = `10.0.0.${Math.floor(Math.random() * 250)}-${path}`;
    expect(await allowed(most + 5, path, address)).toBe(most);
    const refused = await ask(path, address);
    expect(refused.headers.get("Retry-After")).toBe("60");
    // Six refusals, recorded in three goes (MED-47).
    expect(recordRefusal.mock.calls.map(([, { times }]) => times)).toEqual([1, 1, 2]);
    expect((await ask(path, "10.9.9.9")).status).toBe(200);
  });

  it("explains it on a page in the visitor's language", async () => {
    await allowed(300, "/events", "10.1.1.1");
    const page = await ask("/events", "10.1.1.1", { cookie: "meda_locale=am" });
    expect(page.headers.get("Content-Type")).toContain("text/html");
    expect(await page.text()).toContain("ደቂቃ");
  });

  it("counts pages loaded by an open page on their own, so they don't use up the visitor's", async () => {
    expect(await allowed(400, "/people/abc", "10.1.1.2", { "sec-fetch-dest": "empty" })).toBe(400);
    expect((await ask("/people/abc", "10.1.1.2")).status).toBe(200);
  });

  it("counts a search as the visitor's, though a page asks for it", async () => {
    expect(await allowed(400, "/api/events/search?q=run", "10.1.1.4", { "sec-fetch-dest": "empty" })).toBe(300);
  });

  it("never sees Chapa's signed webhook or the scheduled jobs", () => {
    for (const path of ["/api/payments/chapa/webhook", "/api/cron/decide-payouts", "/api/cron/end-lapsed-holds", "/api/cron/sweep-pictures"]) expect(matches(path)).toBe(false);
  });

  it("still asks for an account on the page that adds an event", async () => {
    getSession.mockResolvedValue({ response: null, headers: new Headers() });
    expect((await ask("/events/new", "10.1.1.3")).headers.get("location")).toContain("/auth/sign-in");
  });
});
