// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { organizationMembers, organizations, sessions, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { deviceLimitFor, isDueToNote, keepWithinDeviceLimit, listDevices, noteSeen, signOutDevices, signOutStaffMember } from "@/lib/devices/queries";

const NOW = new Date("2026-12-23T09:00:00Z");
const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000);
const LATER = new Date("2026-12-30T09:00:00Z");

let db: Database;
let close: () => Promise<void>;

/** A sign-in last used so many minutes ago; its token is its id. */
async function device(id: string, seen: number, more: Partial<typeof sessions.$inferInsert> = {}) {
  await db.insert(sessions).values({ id, token: id, userId: "staff", device: "phone-chrome", createdAt: minutesAgo(seen), lastSeenAt: minutesAgo(seen), expiresAt: LATER, ...more });
}
const left = async (userId = "staff") => (await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.userId, userId))).map(({ id }) => id).sort();

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
beforeEach(async () => {
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, "owner", "staff", "other-staff", "regular", "admin");
  await db.update(users).set({ role: "admin" }).where(eq(users.id, "admin"));
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [{ id: bole }, { id: other }] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other pitch" }]).returning({ id: organizations.id });
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId: bole, role: "owner", joinedAt: NOW },
    { userId: "staff", organizationId: bole, role: "manager", joinedAt: NOW },
    { userId: "other-staff", organizationId: other, role: "manager", joinedAt: NOW },
  ]);
});
afterAll(() => close());

describe("how many devices", () => {
  it("is 3 for a partner's team, 2 for admins and 10 for everyone else", async () => {
    const limits = await Promise.all(["owner", "staff", "admin", "regular"].map((id) => deviceLimitFor(db, id)));
    expect(limits).toEqual([3, 3, 2, 10]);
  });
});

describe("a new sign-in", () => {
  const signIn = (token: string) => keepWithinDeviceLimit(db, { token, now: NOW });

  it("changes nothing within the limit", async () => {
    await device("a", 60);
    await device("b", 30);
    await device("new", 0);
    expect(await signIn("new")).toEqual([]);
    expect(await left()).toEqual(["a", "b", "new"]);
  });

  it("signs out the device used longest ago, whenever it signed in", async () => {
    await device("signed-in-first", 30, { createdAt: minutesAgo(5000) });
    await device("quiet", 600, { device: "computer-firefox" });
    await device("busy", 5);
    await device("new", 0);
    expect(await signIn("new")).toEqual([{ id: "quiet", device: "computer-firefox", lastSeenAt: minutesAgo(600) }]);
    expect(await left()).toEqual(["busy", "new", "signed-in-first"]);
  });

  it("brings an account that was far over the limit back within it", async () => {
    for (let index = 1; index <= 5; index += 1) await device(`old-${index}`, index);
    await device("new", 0);
    expect((await signIn("new")).map(({ id }) => id)).toEqual(["old-3", "old-4", "old-5"]);
  });

  it("keeps itself, even if its clock says it was used longest ago", async () => {
    for (const id of ["a", "b", "c"]) await device(id, 0);
    await device("new", 10);
    await signIn("new");
    expect(await left()).toContain("new");
    expect(await left()).toHaveLength(3);
  });

  it("counts neither an admin's view, ended sign-ins, nor anyone else's", async () => {
    await device("view", 900, { impersonatedBy: "admin" });
    await device("ended", 900, { expiresAt: minutesAgo(1) });
    await device("theirs", 900, { userId: "owner" });
    await device("a", 60);
    await device("b", 30);
    await device("new", 0);
    expect(await signIn("new")).toEqual([]);
  });

  it("does nothing for a session that already ended", async () => {
    expect(await signIn("gone")).toEqual([]);
  });
});

describe("the list", () => {
  it("shows the person's own devices, the one used last first", async () => {
    await device("a", 60);
    await device("b", 5);
    await device("view", 1, { impersonatedBy: "admin" });
    await device("ended", 1, { expiresAt: NOW });
    expect((await listDevices(db, { userId: "staff", now: NOW })).map(({ id }) => id)).toEqual(["b", "a"]);
  });
});

describe("signing devices out", () => {
  beforeEach(async () => {
    for (const id of ["here", "a", "b"]) await device(id, 1);
    await device("theirs", 1, { userId: "owner" });
    await device("view", 1, { impersonatedBy: "admin" });
  });

  it("ends the one asked for", async () => {
    await signOutDevices(db, { userId: "staff", currentId: "here", deviceId: "a", now: NOW });
    expect(await left()).toEqual(["b", "here", "view"]);
  });

  it("ends all but this one", async () => {
    await signOutDevices(db, { userId: "staff", currentId: "here", now: NOW });
    expect(await left()).toEqual(["here", "view"]);
  });

  it("never ends someone else's, or the one in use", async () => {
    await signOutDevices(db, { userId: "staff", currentId: "here", deviceId: "theirs", now: NOW });
    await signOutDevices(db, { userId: "staff", currentId: "here", deviceId: "here", now: NOW });
    expect(await left("owner")).toEqual(["theirs"]);
    expect(await left()).toEqual(["a", "b", "here", "view"]);
  });
});

describe("a partner's owner", () => {
  beforeEach(async () => {
    for (const userId of ["owner", "staff", "other-staff", "regular"]) await device(`${userId}-phone`, 1, { userId });
  });

  it("signs their own staff out everywhere", async () => {
    await device("staff-laptop", 1);
    expect(await signOutStaffMember(db, { ownerId: "owner", userId: "staff", now: NOW })).toEqual({ ok: true });
    expect(await left()).toEqual([]);
  });

  it("can't sign out themselves, another partner's staff or a regular person this way", async () => {
    for (const userId of ["owner", "other-staff", "regular"]) {
      await signOutStaffMember(db, { ownerId: "owner", userId, now: NOW });
      expect(await left(userId)).toEqual([`${userId}-phone`]);
    }
  });

  it("is the only one who can", async () => {
    for (const ownerId of ["staff", "regular", "admin"]) {
      expect(await signOutStaffMember(db, { ownerId, userId: "staff", now: NOW })).toEqual({ ok: false, reason: "not-owner" });
    }
    expect(await left()).toEqual(["staff-phone"]);
  });
});

describe("noting a device in use", () => {
  it("writes at most once in ten minutes", async () => {
    await device("a", 9);
    await device("b", 11);
    expect([isDueToNote(minutesAgo(9), NOW), isDueToNote(minutesAgo(11), NOW)]).toEqual([false, true]);
    for (const sessionId of ["a", "b"]) await noteSeen(db, { sessionId, now: NOW });
    const seen = await listDevices(db, { userId: "staff", now: NOW });
    expect(seen.map(({ id, lastSeenAt }) => [id, lastSeenAt])).toEqual([["b", NOW], ["a", minutesAgo(9)]]);
  });
});
