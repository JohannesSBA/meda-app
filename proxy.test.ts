// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

// Only the matcher is under test; the Neon Auth client behind the proxy is never created.
vi.mock("@/lib/auth/server", () => ({ getAuth: vi.fn(), SIGN_IN_PATH: "/auth/sign-in" }));

const { config } = await import("@/proxy");
import { checkInPath, eventPath, managePath, paymentReturnPath, PUBLIC_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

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

  it.each(["/auth/sign-in", ...Object.values(PUBLIC_ROUTES), "/events?q=bole"])("leaves %s public", (path) => {
    expect(matches(path)).toBe(false);
  });
});
