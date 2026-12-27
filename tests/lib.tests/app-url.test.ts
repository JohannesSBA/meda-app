import { describe, expect, it } from "vitest";
import { appUrl, readAppUrl } from "@/lib/app-url";

describe("readAppUrl", () => {
  it("uses APP_URL, keeping only its origin", () => {
    expect(readAppUrl({ APP_URL: "https://meda.et/some/path" })).toBe("https://meda.et");
  });
  it("falls back to localhost, but never in production", () => {
    expect(readAppUrl({})).toBe("http://localhost:3000");
    expect(readAppUrl({ APP_ENV: "test" })).toBe("http://localhost:3000");
    expect(() => readAppUrl({ APP_ENV: "production" })).toThrow(/APP_URL must be set/);
  });
  it("refuses a malformed APP_URL", () => {
    expect(() => readAppUrl({ APP_URL: "meda.et" })).toThrow(/APP_URL/);
    expect(() => readAppUrl({ APP_URL: "ftp://meda.et" })).toThrow(/APP_URL/);
  });
});

describe("appUrl", () => {
  it("joins a path onto the origin", () => {
    expect(appUrl("/events/abc", { APP_URL: "https://meda.et" })).toBe("https://meda.et/events/abc");
  });
});
