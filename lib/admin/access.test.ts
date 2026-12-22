// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { adminIdentityBootstrap, userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { bootstrapAdminIdentity, setAdminAccess } from "@/lib/admin/bootstrap";
import { hasAdminAccess } from "@/lib/admin/queries";
import { rememberPerson } from "@/lib/people/queries";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
const { isAdmin } = await import("@/lib/admin/access");
const NOW = new Date("2026-12-22T12:00:00Z");

describe("database admin identity (MED-6)", () => {
  beforeAll(async () => { ({ db, close } = await createTestDb()); });
  beforeEach(async () => {
    await db.delete(adminIdentityBootstrap);
    await db.delete(userProfiles);
  });
  afterAll(async () => { await close(); });

  it("defaults old/new profiles to non-admin and ignores legacy environment grants", async () => {
    await rememberPerson(db, { userId: "person", name: "Person", now: NOW });
    vi.stubEnv("ADMIN_USER_IDS", "person,missing");
    try {
      expect(await isAdmin("person")).toBe(false);
      expect(await isAdmin("missing")).toBe(false);
      expect(await isAdmin(null)).toBe(false);
      expect(await hasAdminAccess(db, undefined)).toBe(false);
      const [profile] = await db.select().from(userProfiles);
      expect(profile.isAdmin).toBe(false);
    } finally { vi.unstubAllEnvs(); }
  });

  it("reads grants and revocations on each decision even for an existing session", async () => {
    await rememberPerson(db, { userId: "person", name: "Person", now: NOW });
    expect(await isAdmin("person")).toBe(false);
    await setAdminAccess(db, "person", true, NOW);
    expect(await isAdmin("person")).toBe(true);
    await setAdminAccess(db, "person", false, NOW);
    expect(await isAdmin("person")).toBe(false);
    await expect(setAdminAccess(db, "missing", true, NOW)).rejects.toThrow("existing profile");
  });

  it("ordinary profile upserts cannot grant or revoke admin status, including extra untrusted properties", async () => {
    const malicious = { userId: "person", name: "Person", isAdmin: true, is_admin: true, now: NOW };
    await rememberPerson(db, malicious);
    expect(await isAdmin("person")).toBe(false);
    await setAdminAccess(db, "person", true, NOW);
    const renamed = { ...malicious, name: "New name", isAdmin: false, email: "new@example.com" };
    await rememberPerson(db, renamed);
    expect(await isAdmin("person")).toBe(true);
    expect((await db.select().from(userProfiles))[0]).toMatchObject({ name: "New name", email: "new@example.com", isAdmin: true });
  });

  it("bootstraps existing and inactive legacy admins once without restoring revoked access on rerun", async () => {
    await rememberPerson(db, { userId: "existing", name: "Original name", email: "owner@example.com", now: NOW });
    expect(await bootstrapAdminIdentity(db, new Set(["existing", "inactive"]), NOW)).toBe(true);
    expect(await isAdmin("existing")).toBe(true);
    expect(await isAdmin("inactive")).toBe(true);
    expect((await db.select().from(userProfiles).where(eq(userProfiles.userId, "existing")))[0]).toMatchObject({ name: "Original name", email: "owner@example.com" });
    await setAdminAccess(db, "existing", false, NOW);
    expect(await bootstrapAdminIdentity(db, new Set(["existing", "other"]), NOW)).toBe(false);
    expect(await isAdmin("existing")).toBe(false);
    expect(await isAdmin("other")).toBe(false);
  });

  it("rejects an empty bootstrap and rolls back its marker and grants if a profile write fails", async () => {
    await expect(bootstrapAdminIdentity(db, new Set(), NOW)).rejects.toThrow("nonempty");
    await db.execute(sql`CREATE FUNCTION refuse_admin_test() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id = 'z-fail' THEN RAISE EXCEPTION 'test failure'; END IF; RETURN NEW; END $$`);
    await db.execute(sql`CREATE TRIGGER refuse_admin_test BEFORE INSERT ON user_profiles FOR EACH ROW EXECUTE FUNCTION refuse_admin_test()`);
    try {
      await expect(bootstrapAdminIdentity(db, new Set(["a-first", "z-fail"]), NOW)).rejects.toThrow();
      expect(await db.select().from(adminIdentityBootstrap)).toHaveLength(0);
      expect(await isAdmin("a-first")).toBe(false);
    } finally {
      await db.execute(sql`DROP TRIGGER refuse_admin_test ON user_profiles`);
      await db.execute(sql`DROP FUNCTION refuse_admin_test()`);
    }
  });

  it("fails closed when the database is unavailable instead of falling back to env", async () => {
    const broken = vi.spyOn(db, "select").mockImplementationOnce(() => { throw new Error("unavailable"); });
    try { await expect(isAdmin("person")).rejects.toThrow("unavailable"); }
    finally { broken.mockRestore(); }
  });
});
