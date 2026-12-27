// @vitest-environment node
import { describe, expect, it } from "vitest";
import { isCronRequest } from "@/lib/cron/auth";

const SECRET = "s".repeat(32);
const request = (authorization?: string) => new Request("http://localhost/api/cron/x", { headers: authorization ? { authorization } : {} });

describe("isCronRequest", () => {
  it("lets in only the scheduler's bearer secret", () => {
    expect(isCronRequest(request(`Bearer ${SECRET}`), SECRET)).toBe(true);
    expect(isCronRequest(request(`Bearer ${SECRET}x`), SECRET)).toBe(false);
    expect(isCronRequest(request(SECRET), SECRET)).toBe(false);
    expect(isCronRequest(request(), SECRET)).toBe(false);
  });

  it("lets nobody in without a long enough secret configured", () => {
    expect(isCronRequest(request("Bearer "), undefined)).toBe(false);
    expect(isCronRequest(request("Bearer "), "  ")).toBe(false);
    expect(isCronRequest(request("Bearer short"), "short")).toBe(false);
  });
});
