// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it, vi } from "vitest";

// Only the matcher is under test; the Neon Auth client behind the proxy is never created.
vi.mock("@/lib/auth/server", () => ({ getAuth: vi.fn(), SIGN_IN_PATH: "/auth/sign-in" }));

const { config } = await import("@/proxy");
import { PUBLIC_ROUTES, SIGNED_IN_ROUTES } from "@/lib/routes";

const matches = (url: string) => unstable_doesMiddlewareMatch({ config, url });

describe("proxy matcher", () => {
  it.each(Object.values(SIGNED_IN_ROUTES))("asks for an account on %s and the pages under it", (path) => {
    expect(matches(path)).toBe(true);
    expect(matches(`${path}/anything`)).toBe(true);
  });

  it.each(["/auth/sign-in", ...Object.values(PUBLIC_ROUTES), "/events?q=bole"])("leaves %s public", (path) => {
    expect(matches(path)).toBe(false);
  });
});
