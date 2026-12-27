// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const LOCAL_URL = "postgresql://meda:meda@localhost:5432/meda_app";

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
    vi.stubEnv("DATABASE_URL", LOCAL_URL);
    const { getDb } = await import("@/lib/db/client");

    const first = getDb();
    expect(first).toBe(getDb());
    expect(first.query.events).toBeDefined();
  });
});
