// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    has: (name: string) => jar.has(name),
    delete: (name: string) => void jar.delete(name),
  }),
}));

const { takeReturnPath } = await import("@/lib/auth/return-cookie");

describe("takeReturnPath", () => {
  beforeEach(() => jar.clear());

  it("uses the remembered page once", async () => {
    jar.set("meda-return-to", "/my-events?page=2");
    expect(await takeReturnPath("/dashboard")).toBe("/my-events?page=2");
    expect(jar.has("meda-return-to")).toBe(false);
    expect(await takeReturnPath("/dashboard")).toBe("/dashboard");
  });

  it("ignores a cookie that isn't a path on this site", async () => {
    jar.set("meda-return-to", "https://evil.example/");
    expect(await takeReturnPath("/dashboard")).toBe("/dashboard");
    expect(jar.has("meda-return-to")).toBe(false);
  });
});
