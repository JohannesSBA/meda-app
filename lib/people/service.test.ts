// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { synchronizeAuthProfile } = await import("@/lib/people/service");

describe("authenticated profile synchronization", () => {
  beforeAll(async () => { ({ db, close } = await createTestDb()); });
  afterAll(async () => { await close(); });
  it("materializes an inactive sign-in as a regular user and never copies role claims", async () => {
    const user = { id: "new", name: "Hana", email: "hana@example.com", createdAt: new Date("2026-01-01"), isAdmin: true, role: "admin" };
    await synchronizeAuthProfile(user);
    expect((await db.select().from(userProfiles))[0]).toMatchObject({ userId: "new", name: "Hana", isAdmin: false });
    await db.update(userProfiles).set({ isAdmin: true }).where(eq(userProfiles.userId, "new"));
    await synchronizeAuthProfile({ ...user, name: "Hana B" });
    expect((await db.select().from(userProfiles))[0]).toMatchObject({ name: "Hana B", isAdmin: true });
  });
  it("materializes an account with an empty display name using its server-supplied email", async () => {
    await synchronizeAuthProfile({ id: "empty", name: " ", email: "empty@example.com", createdAt: new Date("2026-01-01") });
    expect((await db.select().from(userProfiles).where(eq(userProfiles.userId, "empty")))[0]).toMatchObject({ name: "empty@example.com", isAdmin: false });
  });
});
