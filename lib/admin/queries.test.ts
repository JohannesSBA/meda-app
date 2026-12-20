// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import {
  cancelEventAsAdmin,
  findAccount,
  isShutOut,
  listAdminActions,
  recordAdminAction,
  removeBan,
  saveBan,
  searchAccounts,
  searchEventsForAdmin,
} from "@/lib/admin/queries";
import { lockEventForBooking } from "@/lib/bookings/queries";
import { decideBooking } from "@/lib/bookings/rules";
import type { Database } from "@/lib/db/client";
import { accountBans, adminActions, bookings, events, groups, notifications, payments, userProfiles, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { getEventDetails, listEventsInArea, listGroupGames, listHappeningSoon, searchEvents } from "@/lib/events/queries";
import { createGroup, setGroupVerified } from "@/lib/groups/queries";

const NOW = new Date("2026-12-19T08:00:00Z");
const ADMIN = "admin-1";
const HOST = "host-1";

const game = (overrides: Partial<NewEventRow> = {}): NewEventRow => ({
  title: "Bole morning run",
  kind: "running",
  venue: "Friendship Park",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-20T05:00:00Z"),
  durationMinutes: 60,
  priceSantim: 0,
  capacity: 20,
  organizerId: HOST,
  ...overrides,
});

describe("admin data (issue #80)", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(adminActions);
    await db.delete(accountBans);
    await db.delete(payments);
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(groups);
    await db.delete(userProfiles);
    await db.insert(userProfiles).values([
      { userId: ADMIN, name: "Selam Admin", email: "selam@example.com" },
      { userId: HOST, name: "Dawit Host", email: "dawit@example.com" },
      { userId: "guest-1", name: "Hana Guest", email: null },
    ]);
  });
  afterAll(async () => {
    await close();
  });

  describe("searchAccounts", () => {
    it("finds people by part of their name or email, ignoring case, or by their exact id", async () => {
      expect((await searchAccounts(db, { query: "dAWIT" })).map((a) => a.userId)).toEqual([HOST]);
      expect((await searchAccounts(db, { query: "@example" })).map((a) => a.userId)).toEqual([HOST, ADMIN]);
      expect((await searchAccounts(db, { query: "guest-1" })).map((a) => a.name)).toEqual(["Hana Guest"]);
      expect(await searchAccounts(db, { query: "   " })).toEqual([]);
    });

    it("treats % and _ as plain characters", async () => {
      expect(await searchAccounts(db, { query: "%" })).toEqual([]);
      expect(await searchAccounts(db, { query: "_" })).toEqual([]);
    });

    it("lists banned accounts first, with the ban", async () => {
      await saveBan(db, { userId: "guest-1", label: "Hana Guest", reason: "Spam", adminId: ADMIN, now: NOW });
      const [first] = await searchAccounts(db, { query: "a" });
      expect(first).toMatchObject({ userId: "guest-1", ban: { reason: "Spam", bannedAt: NOW, bannedBy: ADMIN } });
      expect(await findAccount(db, HOST)).toMatchObject({ userId: HOST, ban: null });
      expect(await findAccount(db, "nobody")).toBeNull();
    });
  });

  describe("bans", () => {
    it("records a ban and its lifting in the admin log, once each", async () => {
      expect(await saveBan(db, { userId: HOST, label: "Dawit Host", reason: "Fake events", adminId: ADMIN, now: NOW })).toEqual({ ok: true });
      expect(await saveBan(db, { userId: HOST, label: "Dawit Host", reason: "Again", adminId: ADMIN, now: NOW })).toEqual({
        ok: false,
        reason: "already-banned",
      });
      expect(await removeBan(db, { userId: HOST, label: "Dawit Host", adminId: ADMIN, now: NOW })).toEqual({ ok: true });
      expect(await removeBan(db, { userId: HOST, label: "Dawit Host", adminId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "not-banned" });
      const log = await listAdminActions(db);
      expect(log.map((entry) => [entry.action, entry.targetId, entry.reason, entry.adminName])).toEqual(
        expect.arrayContaining([
          ["ban", HOST, "Fake events", "Selam Admin"],
          ["unban", HOST, null, "Selam Admin"],
        ]),
      );
      expect(log).toHaveLength(2);
    });

    it("refuses a blank reason in the database too", async () => {
      await expect(saveBan(db, { userId: HOST, label: null, reason: "  ", adminId: ADMIN, now: NOW })).rejects.toThrow();
    });

    it("hides a banned host's events everywhere people find events, and shows them again when lifted", async () => {
      const groupId = await createGroup(db, { userId: HOST, input: { name: "Bole runners", kind: "club", area: "Bole" } });
      const [{ id: eventId }] = await db.insert(events).values(game({ groupId })).returning({ id: events.id });
      const bounds = { south: 8, north: 10, west: 38, east: 39 };
      const visible = async () => ({
        search: (await searchEvents(db, { query: "", page: 1, now: NOW })).items.length,
        map: (await listEventsInArea(db, { bounds, now: NOW, limit: 10 })).length,
        soon: (await listHappeningSoon(db, { userId: "guest-1", now: NOW, limit: 10 })).length,
        group: (await listGroupGames(db, { groupId, now: NOW, limit: 10 })).length,
        banned: (await getEventDetails(db, eventId, NOW))?.hostBanned,
      });

      expect(await visible()).toEqual({ search: 1, map: 1, soon: 1, group: 1, banned: false });
      await saveBan(db, { userId: HOST, label: "Dawit Host", reason: "Fake events", adminId: ADMIN, now: NOW });
      expect(await visible()).toEqual({ search: 0, map: 0, soon: 0, group: 0, banned: true });

      const event = await db.transaction((tx) => lockEventForBooking(tx, eventId));
      expect(event?.hostBanned).toBe(true);
      expect(decideBooking({ event, taken: 0, existing: null, userId: "guest-1", spots: 1, now: NOW })).toEqual({ ok: false, reason: "not-found" });

      await removeBan(db, { userId: HOST, label: "Dawit Host", adminId: ADMIN, now: NOW });
      expect(await visible()).toEqual({ search: 1, map: 1, soon: 1, group: 1, banned: false });
    });

    it("never hides an event whose host's account was deleted", async () => {
      await db.insert(events).values(game({ organizerId: null }));
      await saveBan(db, { userId: HOST, label: null, reason: "x", adminId: ADMIN, now: NOW });
      expect((await searchEvents(db, { query: "", page: 1, now: NOW })).items).toHaveLength(1);
    });
  });

  describe("searchEventsForAdmin", () => {
    it("finds events by title or id, cancelled ones last, with the host and whether they are banned", async () => {
      const [{ id: soon }] = await db.insert(events).values(game({ title: "Bole sunrise run" })).returning({ id: events.id });
      const [{ id: cancelled }] = await db
        .insert(events)
        .values(game({ title: "Bole night run", startsAt: new Date("2026-12-19T18:00:00Z"), cancelledAt: NOW }))
        .returning({ id: events.id });
      await db.insert(events).values(game({ title: "Yoga in Kazanchis" }));

      const found = await searchEventsForAdmin(db, { query: "bole" });
      expect(found.map((event) => event.id)).toEqual([soon, cancelled]);
      expect(found[0]).toMatchObject({ hostId: HOST, hostName: "Dawit Host", hostBanned: false });
      expect((await searchEventsForAdmin(db, { query: cancelled })).map((event) => event.id)).toEqual([cancelled]);
      expect(await searchEventsForAdmin(db, { query: "" })).toEqual([]);
    });
  });

  describe("cancelEventAsAdmin", () => {
    let eventId: string;
    let paidBooking: string;

    beforeEach(async () => {
      [{ id: eventId }] = await db.insert(events).values(game({ priceSantim: 10000 })).returning({ id: events.id });
      [{ id: paidBooking }] = await db.insert(bookings).values({ eventId, userId: "guest-1", spots: 1, status: "confirmed" }).returning({ id: bookings.id });
      await db.insert(payments).values({ txRef: "meda-1", bookingId: paidBooking, eventId, userId: "guest-1", amountSantim: 10000, spots: 1, status: "paid" });
    });

    const cancel = (confirms: (title: string) => boolean, now = NOW) =>
      cancelEventAsAdmin(db, { eventId, adminId: ADMIN, reason: "Fake event", confirms, now });

    it("cancels like the host would: bookings cancelled, guests notified, paid ones owed a refund, and logs it", async () => {
      const result = await cancel((title) => title === "Bole morning run");
      expect(result).toEqual({ ok: true, cancelledGuestIds: ["guest-1"], refundDue: ["meda-1"], title: "Bole morning run" });
      expect((await db.select().from(events).where(eq(events.id, eventId)))[0].cancelledAt).toEqual(NOW);
      expect((await db.select().from(bookings).where(eq(bookings.id, paidBooking)))[0].status).toBe("cancelled");
      expect((await db.select().from(payments))[0].status).toBe("refund_due");
      expect(await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications)).toEqual([
        { userId: "guest-1", kind: "event_cancelled" },
      ]);
      expect(await db.select().from(adminActions)).toEqual([
        expect.objectContaining({ adminId: ADMIN, action: "delete_event", targetKind: "event", targetId: eventId, targetLabel: "Bole morning run", reason: "Fake event" }),
      ]);
    });

    it("changes nothing when the typed title doesn't match", async () => {
      expect(await cancel(() => false)).toEqual({ ok: false, reason: "confirm" });
      expect((await db.select().from(events).where(eq(events.id, eventId)))[0].cancelledAt).toBeNull();
      expect(await db.select().from(adminActions)).toEqual([]);
    });

    it("refuses an event that started or was already cancelled, and a missing one", async () => {
      expect(await cancel(() => true, new Date("2026-12-20T05:30:00Z"))).toEqual({ ok: false, reason: "started" });
      await cancel(() => true);
      expect(await cancel(() => true)).toEqual({ ok: false, reason: "cancelled" });
      expect(await cancelEventAsAdmin(db, { eventId: "nope", adminId: ADMIN, reason: "x", confirms: () => true, now: NOW })).toEqual({ ok: false, reason: "no-event" });
      expect(
        await cancelEventAsAdmin(db, { eventId: "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d", adminId: ADMIN, reason: "x", confirms: () => true, now: NOW }),
      ).toEqual({ ok: false, reason: "no-event" });
      expect(await db.select().from(adminActions)).toHaveLength(1);
    });
  });

  describe("account deletion and the log", () => {
    it("removes the ban and drops the account's name from log entries, keeping the id", async () => {
      await saveBan(db, { userId: HOST, label: "Dawit Host", reason: "Fake events", adminId: ADMIN, now: NOW });
      await recordAdminAction(db, { adminId: ADMIN, action: "delete_account", targetKind: "account", targetId: HOST, reason: "Fraud", now: NOW });
      await deleteAccountData(db, { userId: HOST, now: new Date() });
      expect(await db.select().from(accountBans)).toEqual([]);
      const log = await db.select().from(adminActions);
      expect(log.map((entry) => [entry.action, entry.targetId, entry.targetLabel])).toEqual(
        expect.arrayContaining([
          ["ban", HOST, null],
          ["delete_account", HOST, null],
        ]),
      );
    });

    it("keeps an account shut out after an admin deletes it, though its ban row is gone", async () => {
      expect(await isShutOut(db, HOST)).toBe(false);
      await saveBan(db, { userId: HOST, label: "Dawit Host", reason: "Fake events", adminId: ADMIN, now: NOW });
      expect(await isShutOut(db, HOST)).toBe(true);
      await recordAdminAction(db, { adminId: ADMIN, action: "delete_account", targetKind: "account", targetId: HOST, reason: "Fraud", now: NOW });
      await deleteAccountData(db, { userId: HOST, now: new Date() });
      expect(await isShutOut(db, HOST)).toBe(true);
      // Deleting an event that happens to share the id isn't an account deletion.
      await recordAdminAction(db, { adminId: ADMIN, action: "delete_event", targetKind: "event", targetId: "guest-1", reason: "Scam", now: NOW });
      expect(await isShutOut(db, "guest-1")).toBe(false);
    });
  });

  describe("group verification", () => {
    it("is logged with the group's name", async () => {
      const groupId = await createGroup(db, { userId: HOST, input: { name: "Bole runners", kind: "club", area: "Bole" } });
      await setGroupVerified(db, { groupId, adminId: ADMIN, verified: true, reviewedName: "Bole runners", now: NOW });
      await setGroupVerified(db, { groupId, adminId: ADMIN, verified: false, now: NOW });
      expect((await listAdminActions(db)).map((entry) => [entry.action, entry.targetKind, entry.targetLabel]).sort()).toEqual([
        ["unverify_group", "group", "Bole runners"],
        ["verify_group", "group", "Bole runners"],
      ]);
    });
  });
});
