// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    has: (name: string) => jar.has(name),
    delete: (name: string) => void jar.delete(name),
  }),
}));

const { readReturnPath, rememberReturnPath, takeReturnPath } = await import("@/lib/auth/return-cookie");

beforeEach(() => jar.clear());

describe("rememberReturnPath", () => {
  const sentWith = (next: string) => {
    const form = new FormData();
    form.set("next", next);
    return form;
  };

  it("keeps the page the form was sent with, and the earlier one when it has none", async () => {
    await rememberReturnPath(sentWith("/my-events?page=2"));
    await rememberReturnPath(new FormData());
    expect(await takeReturnPath("/dashboard")).toBe("/my-events?page=2");
  });

  it.each(["https://evil.example/", "//evil.example", "/auth/sign-in"])("never keeps %s", async (next) => {
    await rememberReturnPath(sentWith(next));
    expect(jar.size).toBe(0);
  });
});

describe("readReturnPath", () => {
  it("leaves the remembered page for later", async () => {
    expect(await readReturnPath()).toBeNull();
    jar.set("meda-return-to", "/partner-invite/abc");
    expect(await readReturnPath()).toBe("/partner-invite/abc");
    expect(await takeReturnPath("/dashboard")).toBe("/partner-invite/abc");
  });
});

describe("takeReturnPath", () => {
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
