import { describe, expect, it } from "vitest";
import { readDatabaseUrl } from "@/lib/db/config";

const NEON_URL =
  "postgresql://neondb_owner:secret@ep-example-123.us-east-1.aws.neon.tech/meda_app?sslmode=require";

describe("readDatabaseUrl", () => {
  it("returns a valid Neon connection string", () => {
    expect(readDatabaseUrl({ DATABASE_URL: NEON_URL })).toBe(NEON_URL);
  });

  it("accepts the short postgres:// scheme and trims whitespace", () => {
    expect(readDatabaseUrl({ DATABASE_URL: "  postgres://u:p@localhost/meda  " })).toBe(
      "postgres://u:p@localhost/meda",
    );
  });

  it.each([undefined, "", "   "])("explains how to fix a missing value (%j)", (value) => {
    expect(() => readDatabaseUrl({ DATABASE_URL: value })).toThrow(/DATABASE_URL is not set/);
  });

  it("rejects text that isn't a URL", () => {
    expect(() => readDatabaseUrl({ DATABASE_URL: "neon database" })).toThrow(/not a valid URL/);
  });

  it("rejects other URL schemes", () => {
    expect(() => readDatabaseUrl({ DATABASE_URL: "https://console.neon.tech/app" })).toThrow(
      /must start with postgresql:\/\/, not https:\/\//,
    );
  });

  it("rejects a URL without a database name", () => {
    expect(() => readDatabaseUrl({ DATABASE_URL: "postgresql://u:p@host/" })).toThrow(
      /host and a database name/,
    );
  });
});
