import { describe, expect, it } from "vitest";
import { readDatabaseUrl, readPoolOptions } from "@/lib/db/config";

const HOSTED_URL = "postgresql://meda:secret@db.example.com/meda_app?sslmode=require";

describe("readDatabaseUrl", () => {
  it("returns a valid connection string", () => {
    expect(readDatabaseUrl({ DATABASE_URL: HOSTED_URL })).toBe(HOSTED_URL);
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
    expect(() => readDatabaseUrl({ DATABASE_URL: "meda database" })).toThrow(/not a valid URL/);
  });

  it("rejects other URL schemes", () => {
    expect(() => readDatabaseUrl({ DATABASE_URL: "https://db.example.com/app" })).toThrow(
      /must start with postgresql:\/\/, not https:\/\//,
    );
  });

  it("rejects a URL without a database name", () => {
    expect(() => readDatabaseUrl({ DATABASE_URL: "postgresql://u:p@host/" })).toThrow(
      /host and a database name/,
    );
  });
});

describe("readPoolOptions", () => {
  it("leaves room for two copies of the app and an admin on a database that takes 7 connections", () => {
    const { max } = readPoolOptions({ DATABASE_URL: HOSTED_URL });
    expect(max * 2).toBeLessThan(7);
  });

  it("stops waiting for a free connection after a while", () => {
    expect(readPoolOptions({ DATABASE_URL: HOSTED_URL })).toMatchObject({
      connectionString: HOSTED_URL,
      connectionTimeoutMillis: 10_000,
    });
  });

  it("takes another number of connections from DATABASE_POOL_SIZE", () => {
    expect(readPoolOptions({ DATABASE_URL: HOSTED_URL, DATABASE_POOL_SIZE: " 8 " }).max).toBe(8);
  });

  it.each(["0", "-1", "2.5", "many"])("rejects DATABASE_POOL_SIZE=%s", (value) => {
    expect(() => readPoolOptions({ DATABASE_URL: HOSTED_URL, DATABASE_POOL_SIZE: value })).toThrow(
      /DATABASE_POOL_SIZE must be a whole number of at least 1/,
    );
  });
});
