import { describe, expect, it } from "vitest";
import { readAuthConfig } from "@/lib/auth/config";

const BASE_URL = "https://ep-example-123.neonauth.c-4.us-east-1.aws.neon.tech/meda_app/auth";
const SECRET = "a-cookie-secret-that-is-32-chars!";

describe("readAuthConfig", () => {
  it("returns the Auth URL and cookie secret", () => {
    expect(readAuthConfig({ NEON_AUTH_BASE_URL: BASE_URL, NEON_AUTH_COOKIE_SECRET: SECRET })).toEqual({
      baseUrl: BASE_URL,
      cookieSecret: SECRET,
    });
  });

  it("says where to find a missing Auth URL", () => {
    expect(() => readAuthConfig({ NEON_AUTH_COOKIE_SECRET: SECRET })).toThrow(
      /NEON_AUTH_BASE_URL is not set.*Neon Console/,
    );
  });

  it("rejects an Auth URL that isn't https", () => {
    expect(() =>
      readAuthConfig({ NEON_AUTH_BASE_URL: "http://localhost/auth", NEON_AUTH_COOKIE_SECRET: SECRET }),
    ).toThrow(/must start with https:\/\//);
    expect(() =>
      readAuthConfig({ NEON_AUTH_BASE_URL: "neon auth", NEON_AUTH_COOKIE_SECRET: SECRET }),
    ).toThrow(/not a valid URL/);
  });

  it("says how to make a missing cookie secret", () => {
    expect(() => readAuthConfig({ NEON_AUTH_BASE_URL: BASE_URL })).toThrow(/openssl rand -base64 32/);
  });

  it("rejects a cookie secret shorter than 32 characters", () => {
    expect(() =>
      readAuthConfig({ NEON_AUTH_BASE_URL: BASE_URL, NEON_AUTH_COOKIE_SECRET: "x".repeat(31) }),
    ).toThrow(/at least 32 characters/);
  });
});
