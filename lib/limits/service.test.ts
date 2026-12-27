// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const countTry = vi.hoisted(() => vi.fn());
const requestHeaders = vi.hoisted(() => new Headers());
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
vi.mock("@/lib/auth/config", () => ({ readAuthConfig: () => ({ secret: "secret" }) }));
vi.mock("@/lib/limits/count", () => ({ countTry }));

const { checkLimit } = await import("@/lib/limits/service");

beforeEach(() => countTry.mockReset().mockResolvedValue({ ok: true }));

describe("checkLimit", () => {
  it("counts by the address our own proxy saw, not one the visitor sent", async () => {
    requestHeaders.set("x-forwarded-for", "1.1.1.1, 196.188.1.1");
    expect(await checkLimit("signIn", { email: "abebe@example.com" })).toEqual({ ok: true });
    expect(countTry).toHaveBeenCalledWith("db", { limit: "signIn", who: { email: "abebe@example.com", address: "196.188.1.1" }, secret: "secret", now: expect.any(Date) });
  });

  it("still counts when no address came with the request", async () => {
    requestHeaders.delete("x-forwarded-for");
    await checkLimit("signIn", { email: "abebe@example.com" });
    expect(countTry.mock.calls[0][1].who.address).toBe("unknown");
  });
});
