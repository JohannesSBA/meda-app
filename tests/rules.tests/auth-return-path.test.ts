import { describe, expect, it } from "vitest";
import { safeReturnPath, signInPathFor } from "@/lib/auth/return-path";

describe("safeReturnPath", () => {
  it.each([
    ["/my-events", "/my-events"],
    ["/events/abc?tab=map#top", "/events/abc?tab=map#top"],
    ["/events/../settings", "/settings"],
  ])("keeps the site path %s", (value, expected) => {
    expect(safeReturnPath(value)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    "",
    "my-events",
    "https://evil.example/",
    "//evil.example/path",
    "/\\evil.example",
    "\\\\evil.example",
    "/events\n/x",
    "javascript:alert(1)",
    "/auth/sign-in",
    "/auth",
    "/api/payments/chapa/webhook",
    `/${"a".repeat(600)}`,
  ])("refuses %s", (value) => {
    expect(safeReturnPath(value)).toBeNull();
  });

  it("keeps encoded characters encoded, so they can't split a header", () => {
    expect(safeReturnPath("/events?q=5-a-side%20bole")).toBe("/events?q=5-a-side%20bole");
    expect(safeReturnPath("/%0d%0aSet-Cookie:x")).toBe("/%0d%0aSet-Cookie:x");
  });
});

describe("signInPathFor", () => {
  it("adds a safe return path, and leaves unsafe ones off", () => {
    expect(signInPathFor("/auth/sign-in", "/events/abc")).toBe("/auth/sign-in?next=%2Fevents%2Fabc");
    expect(signInPathFor("/auth/sign-in", "https://evil.example")).toBe("/auth/sign-in");
    expect(signInPathFor("/auth/sign-in", undefined)).toBe("/auth/sign-in");
  });
});
