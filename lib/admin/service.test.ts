// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { accountBans, adminActions, bookings, events, notifications, payments, sessions, userProfiles, users } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { EmailMessage } from "@/lib/email/send-email";

let db: Database;
let close: () => Promise<void>;
const sent: EmailMessage[] = [];
const reportError = vi.fn();
const notifyOwner = vi.fn();
const api = { startViewingAs: vi.fn(), stopViewingAs: vi.fn() };
const requestHeaders = new Headers();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError, logger: {} }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/auth/server", () => ({ getAuth: () => ({ api }) }));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("@/lib/email/app-sender", () => ({
  appEmailSender: () => async (message: EmailMessage) => {
    sent.push(message);
    return { id: String(sent.length) };
  },
}));

vi.mock("@/lib/account/queries", { spy: true });
const accountQueries = await import("@/lib/account/queries");
const { banAccount, deleteAccountAsAdmin, deleteEventAsAdmin, startViewingAs, stopViewingAs, unbanAccount } = await import("@/lib/admin/service");

const NOW = new Date("2099-12-18T10:00:00Z");
const ADMIN = "admin-1";

describe("admin service (issue #80)", () => {
  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    vi.clearAllMocks();
    sent.length = 0;
    await db.delete(adminActions);
    await db.delete(accountBans);
    await db.delete(payments);
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(userProfiles);
    await db.delete(users);
    await db.insert(users).values([
      { id: "host", name: "Dawit Host", email: "dawit@example.com" },
      { id: "guest", name: "Hana Guest", email: "hana@example.com" },
      { id: "admin-2", name: "Other Admin", email: "other@example.com", role: "admin" },
    ]);
    await db.insert(sessions).values([
      { id: "s-host", token: "t-host", userId: "host", expiresAt: NOW },
      { id: "s-guest", token: "t-guest", userId: "guest", expiresAt: NOW },
    ]);
    await db.insert(userProfiles).values([
      { userId: "host", name: "Dawit Host", email: "dawit@example.com" },
      { userId: "guest", name: "Hana Guest", email: "hana@example.com" },
      { userId: "admin-2", name: "Other Admin" },
    ]);
  });
  afterAll(async () => {
    await close();
  });

  describe("banAccount", () => {
    it("records the ban, signs the person out everywhere, and emails the owner", async () => {
      expect(await banAccount({ adminId: ADMIN, userId: "host", reason: " Fake events ", now: NOW })).toEqual({ ok: true });
      expect(await db.select({ userId: sessions.userId }).from(sessions)).toEqual([{ userId: "guest" }]);
      expect(await db.select().from(accountBans)).toEqual([{ userId: "host", reason: "Fake events", bannedBy: ADMIN, bannedAt: NOW }]);
      expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ subject: "Admin banned Dawit Host" }), expect.anything());
    });

    it("refuses yourself, other admins, a missing reason, unknown accounts and repeat bans", async () => {
      expect(await banAccount({ adminId: ADMIN, userId: ADMIN, reason: "x", now: NOW })).toEqual({ ok: false, reason: "self" });
      expect(await banAccount({ adminId: ADMIN, userId: "admin-2", reason: "x", now: NOW })).toEqual({ ok: false, reason: "admin" });
      expect(await banAccount({ adminId: ADMIN, userId: "host", reason: "  ", now: NOW })).toEqual({ ok: false, reason: "reason" });
      expect(await banAccount({ adminId: ADMIN, userId: "nobody", reason: "x", now: NOW })).toEqual({ ok: false, reason: "no-account" });
      expect(await db.select().from(sessions)).toHaveLength(2);
      await banAccount({ adminId: ADMIN, userId: "host", reason: "x", now: NOW });
      expect(await banAccount({ adminId: ADMIN, userId: "host", reason: "x", now: NOW })).toEqual({ ok: false, reason: "already-banned" });
    });
  });

  describe("unbanAccount", () => {
    it("lifts the ban", async () => {
      await banAccount({ adminId: ADMIN, userId: "host", reason: "x", now: NOW });
      expect(await unbanAccount({ adminId: ADMIN, userId: "host", now: NOW })).toEqual({ ok: true });
      expect(await db.select().from(accountBans)).toEqual([]);
      expect(await unbanAccount({ adminId: ADMIN, userId: "host", now: NOW })).toEqual({ ok: false, reason: "not-banned" });
    });
  });

  describe("deleteAccountAsAdmin", () => {
    it("needs the account's name typed, then deletes the sign-in and Meda's data and logs it", async () => {
      expect(await deleteAccountAsAdmin({ adminId: ADMIN, userId: "guest", confirm: "Hana", reason: "Asked us to", now: NOW })).toEqual({
        ok: false,
        reason: "confirm",
      });
      expect(await db.select().from(users)).toHaveLength(3);
      expect(await deleteAccountAsAdmin({ adminId: ADMIN, userId: "guest", confirm: "hana guest", reason: "Asked us to", now: NOW })).toEqual({ ok: true });
      expect(await db.select({ id: users.id }).from(users)).toEqual([{ id: "host" }, { id: "admin-2" }]);
      expect(await db.select().from(userProfiles).then((rows) => rows.map((row) => row.userId).sort())).toEqual(["admin-2", "host"]);
      expect(await db.select().from(adminActions)).toEqual([
        expect.objectContaining({ action: "delete_account", targetId: "guest", targetLabel: null, reason: "Asked us to" }),
      ]);
    });

    it("cancels the account's upcoming paid bookings and alerts the owner about the refunds (issue #88)", async () => {
      const [{ id: eventId }] = await db
        .insert(events)
        .values({ title: "Concert", kind: "concert", venue: "Hall", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2099-12-25T18:00:00Z"), durationMinutes: 90, priceSantim: 50000, capacity: 100, organizerId: "host" })
        .returning({ id: events.id });
      const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 1 }).returning({ id: bookings.id });
      await db.insert(payments).values({ txRef: "meda-guest", bookingId, eventId, userId: "guest", amountSantim: 50000, spots: 1, status: "paid" });

      expect(await deleteAccountAsAdmin({ adminId: ADMIN, userId: "guest", confirm: "Hana Guest", reason: "Asked us to", now: NOW })).toEqual({ ok: true });
      expect(await db.select({ status: payments.status }).from(payments)).toEqual([{ status: "refund_due" }]);
      expect(reportError).toHaveBeenCalledWith(expect.any(Error), {
        operation: "payments.refund_due",
        userId: "guest",
        details: { reason: "account-deleted", txRefs: ["meda-guest"] },
      });
    });

    it("leaves everything alone, the log too, when the deletion fails", async () => {
      const failing = vi.spyOn(accountQueries, "deleteAccountData").mockRejectedValue(new Error("database down"));
      await expect(deleteAccountAsAdmin({ adminId: ADMIN, userId: "guest", confirm: "Hana Guest", reason: "x", now: NOW })).rejects.toThrow("database down");
      failing.mockRestore();
      expect(await db.select().from(users)).toHaveLength(3);
      expect(await db.select().from(userProfiles)).toHaveLength(3);
      expect(await db.select().from(adminActions)).toEqual([]);
    });

    it("refuses other admins", async () => {
      expect(await deleteAccountAsAdmin({ adminId: ADMIN, userId: "admin-2", confirm: "Other Admin", reason: "x", now: NOW })).toEqual({
        ok: false,
        reason: "admin",
      });
    });
  });

  describe("deleteEventAsAdmin", () => {
    it("cancels the event, emails its guests, alerts about refunds and the deletion", async () => {
      const [{ id: eventId }] = await db
        .insert(events)
        .values({
          title: "Fake concert",
          kind: "concert",
          venue: "Somewhere",
          area: "Bole",
          latitude: 9,
          longitude: 38.7,
          startsAt: new Date("2099-12-19T13:00:00Z"),
          durationMinutes: 90,
          priceSantim: 50000,
          capacity: 100,
          organizerId: "host",
        })
        .returning({ id: events.id });
      const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "confirmed" }).returning({ id: bookings.id });
      await db.insert(payments).values({ txRef: "meda-x", bookingId, eventId, userId: "guest", amountSantim: 50000, spots: 1, status: "paid" });

      expect(await deleteEventAsAdmin({ adminId: ADMIN, eventId, confirm: "fake", reason: "Scam", now: NOW })).toEqual({ ok: false, reason: "confirm" });
      expect(await deleteEventAsAdmin({ adminId: ADMIN, eventId, confirm: "Fake concert", reason: "", now: NOW })).toEqual({ ok: false, reason: "reason" });
      expect(await deleteEventAsAdmin({ adminId: ADMIN, eventId, confirm: "Fake concert", reason: "Scam", now: NOW })).toEqual({ ok: true, guests: 1 });

      expect(sent.map((message) => message.to)).toEqual(["hana@example.com"]);
      expect(reportError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: "payments.refund_due", userId: ADMIN }));
      expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ subject: "Admin deleted the event Fake concert" }), expect.anything());
      expect(await deleteEventAsAdmin({ adminId: ADMIN, eventId, confirm: "Fake concert", reason: "Scam", now: NOW })).toEqual({ ok: false, reason: "cancelled" });
    });
  });

  describe("viewing Meda as someone (part 2)", () => {
    it("switches the browser, logs it and tells the owner; stopping is logged too", async () => {
      expect(await startViewingAs({ adminId: ADMIN, userId: "guest", now: NOW })).toEqual({ ok: true });
      expect(api.startViewingAs).toHaveBeenCalledWith({ body: { userId: "guest" }, headers: requestHeaders });
      expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ subject: "Admin is viewing Meda as Hana Guest" }), expect.anything());
      await stopViewingAs({ adminId: ADMIN, userId: "guest", label: "Hana Guest", now: NOW });
      expect(api.stopViewingAs).toHaveBeenCalledWith({ headers: requestHeaders });
      const log = await db.select().from(adminActions);
      expect(log.map((entry) => [entry.action, entry.adminId, entry.targetId, entry.targetLabel]).sort()).toEqual([
        ["impersonate_start", ADMIN, "guest", "Hana Guest"],
        ["impersonate_stop", ADMIN, "guest", "Hana Guest"],
      ]);
    });

    it("never views as yourself or another admin, or someone Meda doesn't know", async () => {
      expect(await startViewingAs({ adminId: ADMIN, userId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "self" });
      expect(await startViewingAs({ adminId: ADMIN, userId: "admin-2", now: NOW })).toEqual({ ok: false, reason: "admin" });
      expect(await startViewingAs({ adminId: ADMIN, userId: "nobody", now: NOW })).toEqual({ ok: false, reason: "no-account" });
      await db.insert(accountBans).values({ userId: "guest", reason: "Spam", bannedBy: ADMIN, bannedAt: NOW });
      expect(await startViewingAs({ adminId: ADMIN, userId: "guest", now: NOW })).toEqual({ ok: false, reason: "view-banned" });
      expect(api.startViewingAs).not.toHaveBeenCalled();
    });

    it("logs nothing when the switch fails", async () => {
      api.startViewingAs.mockRejectedValueOnce(new Error("refused"));
      await expect(startViewingAs({ adminId: ADMIN, userId: "guest", now: NOW })).rejects.toThrow("refused");
      api.stopViewingAs.mockRejectedValueOnce(new Error("refused"));
      await expect(stopViewingAs({ adminId: ADMIN, userId: "guest", label: "Hana Guest", now: NOW })).rejects.toThrow("refused");
      expect(await db.select().from(adminActions)).toEqual([]);
    });
  });
});
