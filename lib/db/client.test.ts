// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const NEON_URL = "postgresql://u:p@ep-example-123.us-east-1.aws.neon.tech/meda_app?sslmode=require";

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("getDb", () => {
  it("fails with setup instructions when DATABASE_URL is missing", async () => {
    vi.stubEnv("DATABASE_URL", "");
    const { getDb } = await import("@/lib/db/client");

    expect(() => getDb()).toThrow(/DATABASE_URL is not set/);
  });

  it("creates the client once and reuses it", async () => {
    vi.stubEnv("DATABASE_URL", NEON_URL);
    const { getDb } = await import("@/lib/db/client");

    const first = getDb();
    expect(first).toBe(getDb());
    expect(first.query.events).toBeDefined();
  });
});
