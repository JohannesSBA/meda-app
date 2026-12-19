// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { adminActions, bookings, eventReports, events, hostPayouts, notifications, userProfiles, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() } }));
const notifyOwner = vi.hoisted(() => vi.fn<(message: { subject: string; text: string }, options?: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));

const { dismissEventReports, loadHasReported, loadReportedEvents, reportEvent } = await import("@/lib/reports/service");

const NOW = new Date("2026-12-19T12:00:00Z");
const policy = { pauseThreshold: 3, perDay: 5 };
const game: NewEventRow = {
  title: "Too-good-to-be-true concert",
  kind: "Concert",
  venue: "Millennium Hall",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.79,
  startsAt: new Date("2026-12-31T16:00:00Z"),
  durationMinutes: 180,
  priceSantim: 150000,
  capacity: 500,
  organizerId: "host",
};

let eventId = "";
async function book(userId: string, status: "confirmed" | "pending" = "confirmed") {
  await db.insert(bookings).values({ eventId, userId, spots: 1, status, holdExpiresAt: status === "pending" ? new Date(NOW.getTime() + 600_000) : null });
}
const report = (userId: string, extra: { reason?: string; note?: string; now?: Date } = {}) =>
  reportEvent({ userId, name: `Name ${userId}`, eventId, reason: extra.reason ?? "fake", note: extra.note ?? "", now: extra.now ?? NOW, policy });
const pausedAt = async () => (await db.select({ at: events.salesPausedAt }).from(events).where(eq(events.id, eventId)))[0].at;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(async () => {
  await close();
});
beforeEach(async () => {
  notifyOwner.mockClear();
  await db.delete(hostPayouts);
  await db.delete(events);
  await db.delete(notifications);
  await db.delete(adminActions);
  await db.delete(userProfiles);
  [{ id: eventId }] = await db.insert(events).values(game).returning({ id: events.id });
});

describe("reportEvent", () => {
  it("pauses sales once 3 guests who booked report, tells the host once and emails the owner", async () => {
    for (const guest of ["a", "b", "c", "d"]) await book(guest);
    expect(await report("a")).toEqual({ ok: true, paused: false });
    expect(await report("b", { reason: "host-no-show", note: "Nobody answers the phone" })).toEqual({ ok: true, paused: false });
    expect(await pausedAt()).toBeNull();

    expect(await report("c")).toEqual({ ok: true, paused: true });
    expect(await pausedAt()).toEqual(NOW);
    expect(await report("d")).toEqual({ ok: true, paused: false });

    const told = await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications);
    expect(told).toEqual([{ userId: "host", kind: "sales_paused" }]);
    expect(notifyOwner).toHaveBeenCalledTimes(1);
    expect(notifyOwner.mock.calls[0][0].subject).toContain("Too-good-to-be-true concert");
  });

  it("doesn't let reports from people without a confirmed booking pause sales", async () => {
    await book("held", "pending");
    for (const someone of ["x", "y", "held"]) expect(await report(someone)).toEqual({ ok: true, paused: false });
    expect(await pausedAt()).toBeNull();
    const saved = await db.select({ booked: eventReports.reporterBooked }).from(eventReports);
    expect(saved.every((row) => !row.booked)).toBe(true);
  });

  it("refuses the host, a second report, an unknown reason or event, and more than the day's limit", async () => {
    expect(await report("host")).toEqual({ ok: false, reason: "host" });
    expect(await report("a", { reason: "rude" })).toEqual({ ok: false, reason: "invalid" });
    expect(await reportEvent({ userId: "a", name: "Name a", eventId: "not-a-uuid", reason: "fake", note: "", now: NOW, policy })).toEqual({ ok: false, reason: "not-found" });
    expect(await report("a")).toEqual({ ok: true, paused: false });
    expect(await report("a")).toEqual({ ok: false, reason: "already-reported" });
    expect(await loadHasReported({ eventId, userId: "a" })).toBe(true);
    expect(await loadHasReported({ eventId, userId: "b" })).toBe(false);

    const others = await db
      .insert(events)
      .values(Array.from({ length: 5 }, (_, i) => ({ ...game, title: `Other ${i}` })))
      .returning({ id: events.id });
    for (const other of others.slice(0, 4)) {
      expect(await reportEvent({ userId: "a", name: "Name a", eventId: other.id, reason: "other", note: "", now: NOW, policy })).toMatchObject({ ok: true });
    }
    expect(await reportEvent({ userId: "a", name: "Name a", eventId: others[4].id, reason: "other", note: "", now: NOW, policy })).toEqual({ ok: false, reason: "too-many" });
    // A day later the limit starts again.
    const tomorrow = new Date(NOW.getTime() + 24 * 3_600_000 + 1);
    expect(await reportEvent({ userId: "a", name: "Name a", eventId: others[4].id, reason: "other", note: "", now: tomorrow, policy })).toMatchObject({ ok: true });
  });

  it("sends a payout Meda already decided to pay back to an admin, but not one already sent", async () => {
    const [{ id: other }] = await db.insert(events).values({ ...game, title: "Already paid" }).returning({ id: events.id });
    await db.insert(hostPayouts).values([
      { eventId, hostId: "host", amountSantim: 100, feeSantim: 5, status: "due", dueAt: NOW, reviewedBy: "admin", reviewedAt: NOW },
      { eventId: other, hostId: "host", amountSantim: 100, feeSantim: 5, status: "paid", dueAt: NOW },
    ]);
    for (const guest of ["a", "b", "c"]) await book(guest);
    for (const guest of ["a", "b", "c"]) await report(guest);
    for (const guest of ["a", "b", "c"]) {
      await db.insert(bookings).values({ eventId: other, userId: guest, spots: 1, status: "confirmed" });
      await reportEvent({ userId: guest, name: guest, eventId: other, reason: "fake", note: "", now: NOW, policy });
    }
    const rows = await db.select({ eventId: hostPayouts.eventId, status: hostPayouts.status, reason: hostPayouts.reviewReason, by: hostPayouts.reviewedBy }).from(hostPayouts);
    expect(rows.find((row) => row.eventId === eventId)).toEqual({ eventId, status: "review", reason: "reported", by: null });
    expect(rows.find((row) => row.eventId === other)).toMatchObject({ status: "paid", reason: null });
  });

  it("refuses a cancelled event", async () => {
    await db.update(events).set({ cancelledAt: NOW }).where(eq(events.id, eventId));
    expect(await report("a")).toEqual({ ok: false, reason: "cancelled" });
  });
});

describe("loadReportedEvents and dismissEventReports", () => {
  it("lists paused events first with their reports, and dismissing reopens sales, tells the host and logs it", async () => {
    const [{ id: quiet }] = await db.insert(events).values({ ...game, title: "Quiet run" }).returning({ id: events.id });
    await reportEvent({ userId: "z", name: "Name z", eventId: quiet, reason: "wrong-details", note: "Wrong venue", now: new Date(NOW.getTime() + 60_000), policy });
    for (const guest of ["a", "b", "c"]) await book(guest);
    for (const guest of ["a", "b", "c"]) await report(guest);

    const listed = await loadReportedEvents();
    expect(listed.map((event) => [event.title, event.salesPausedAt !== null, event.reports.length])).toEqual([
      ["Too-good-to-be-true concert", true, 3],
      ["Quiet run", false, 1],
    ]);
    expect(listed[0].reports.find((row) => row.reporterName === "Name a")).toMatchObject({ reason: "fake", reporterBooked: true });
    // A reporter whose first action on Meda was the report is still named for admins.
    expect(listed[1].reports[0]).toMatchObject({ reason: "wrong-details", note: "Wrong venue", reporterName: "Name z", reporterBooked: false });

    expect(await dismissEventReports({ adminId: "admin", eventId, now: NOW })).toEqual({ ok: true });
    expect(await pausedAt()).toBeNull();
    expect((await loadReportedEvents()).map((event) => event.title)).toEqual(["Quiet run"]);
    const told = await db.select({ kind: notifications.kind }).from(notifications);
    expect(told.map((row) => row.kind)).toEqual(["sales_paused", "sales_resumed"]);
    const log = await db.select({ action: adminActions.action, targetId: adminActions.targetId }).from(adminActions);
    expect(log).toEqual([{ action: "dismiss_reports", targetId: eventId }]);

    // Dismissed reports stop counting: it takes 3 new ones to pause again, and the old reporters can't report twice.
    expect(await report("a")).toEqual({ ok: false, reason: "already-reported" });
    expect(await dismissEventReports({ adminId: "admin", eventId, now: NOW })).toEqual({ ok: false, reason: "no-reports" });
  });

  it("dismisses without telling the host when sales weren't paused, and refuses unknown events", async () => {
    await report("a");
    expect(await dismissEventReports({ adminId: "admin", eventId, now: NOW })).toEqual({ ok: true });
    expect(await db.select().from(notifications)).toEqual([]);
    expect(await dismissEventReports({ adminId: "admin", eventId: "00000000-0000-4000-8000-000000000000", now: NOW })).toEqual({ ok: false, reason: "no-event" });
  });
});
