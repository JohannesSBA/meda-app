import { describe, expect, it } from "vitest";
import { appUrl, readAppUrl } from "@/lib/app-url";

describe("readAppUrl", () => {
  it("uses APP_URL, keeping only its origin", () => {
    expect(readAppUrl({ APP_URL: "https://meda.et/some/path" })).toBe("https://meda.et");
  });
  it("falls back to Vercel's production domain, then localhost", () => {
    expect(readAppUrl({ VERCEL_PROJECT_PRODUCTION_URL: "meda.vercel.app" })).toBe("https://meda.vercel.app");
    expect(readAppUrl({})).toBe("http://localhost:3000");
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
