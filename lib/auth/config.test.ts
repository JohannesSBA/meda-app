import { describe, expect, it } from "vitest";
import { readAuthConfig } from "@/lib/auth/config";

const SECRET = "a-secret-that-is-32-characters-long!";

describe("readAuthConfig", () => {
  it("returns Meda's address and the secret", () => {
    expect(readAuthConfig({ APP_URL: "https://meda.example/", BETTER_AUTH_SECRET: SECRET })).toEqual({ appUrl: "https://meda.example", secret: SECRET });
    expect(readAuthConfig({ BETTER_AUTH_SECRET: SECRET }).appUrl).toBe("http://localhost:3000");
  });

  it("says how to make a missing secret", () => {
    expect(() => readAuthConfig({})).toThrow(/BETTER_AUTH_SECRET is not set.*openssl rand -base64 32/);
  });

  it("rejects a short secret without repeating it", () => {
    expect(() => readAuthConfig({ BETTER_AUTH_SECRET: "x".repeat(31) })).toThrow(/at least 32 characters/);
    expect(() => readAuthConfig({ BETTER_AUTH_SECRET: "x".repeat(31) })).not.toThrow(/xxx/);
  });
});
