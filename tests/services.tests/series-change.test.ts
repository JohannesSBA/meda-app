// @vitest-environment node
import { and, asc, eq, gt, isNull } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, eventNotes, eventSeries, featureFlags, hostPayoutAccounts, notifications, organizationContacts, organizationMembers, organizations, payments, userProfiles, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import type { EmailMessage } from "@/lib/email/send-email";
import type { NewEventInput } from "@/lib/events/new-event";
import { HOST_TERMS_VERSION } from "@/lib/hosts/terms";
import { listLeftOverDates } from "@/lib/series/queries";
import type { SeriesPattern } from "@/lib/series/rules";

/** Changing or cancelling a date of a series and every later one (MED-54). */

let db: Database;
let close: () => Promise<void>;
const queries: string[] = [];
const sent: EmailMessage[] = [];
const reportError = vi.fn();
const notifyOwner = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => async (message: EmailMessage) => void sent.push(message) }));

const { cancelEvent, cancelLaterEvents, hostEvent, saveEventEdit, saveLaterDatesEdit } = await import("@/lib/events/service");

// A Tuesday, 15:00 in Addis Ababa.
const NOW = new Date("2026-12-22T12:00:00Z");
const input: NewEventInput = {
  title: "Weeknight 5-a-side",
  kind: "5-a-side",
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-22T15:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  payment: "online",
  capacity: 10,
};
/** Six dates: December 22, 24, 29 and 31, January 5 and 7. */
const repeats: SeriesPattern = { repeats: "weekly", intervalWeeks: 1, weekdays: [2, 4], monthWeek: null, startsOn: "2026-12-22", endsOn: null, maxDates: 6 };
let organizationId = "";

const dates = (seriesId?: string) => db.select().from(events).where(seriesId ? eq(events.seriesId, seriesId) : undefined).orderBy(asc(events.seriesDate), asc(events.startsAt));
const on = async (date: string) => {
  const [row] = await db.select().from(events).where(eq(events.seriesDate, date));
  return row;
};
const at = (date: string, hour = 18) => new Date(`${date}T${String(hour - 3).padStart(2, "0")}:00:00Z`);
const book = async (date: string, userId: string, extra: object = {}) => {
  const [row] = await db.insert(bookings).values({ eventId: (await on(date)).id, userId, spots: 1, status: "confirmed", ...extra }).returning();
  return row;
};
/** Changes `date` and the later ones. */
const change = async (date: string, edit: Partial<NewEventInput> = {}, extra: object = {}) =>
  saveLaterDatesEdit({ eventId: (await on(date)).id, hostId: "staff", input: { ...input, startsAt: at(date), ...edit }, now: NOW, ...extra });
const success = <Result extends { ok: boolean }>(result: Result) => {
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result as Extract<Result, { ok: true }>;
};

beforeAll(async () => {
  ({ db, close } = await createTestDb({ enableChapa: true, onQuery: (query) => void queries.push(query) }));
});
beforeEach(async () => {
  vi.clearAllMocks();
  sent.length = 0;
  await db.delete(payments);
  await db.delete(events);
  await db.delete(eventSeries);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, person("owner", "Tirunesh Dibaba"), "staff", "other", person("abebe", "Abebe Kebede"), "sara");
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other", organizationId: other.id, role: "owner" },
  ]);
  await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "recurring_events"));
  success(await hostEvent({ host: { id: "staff" }, input, now: NOW, asPartner: true, visibility: "link", repeats }));
});
afterAll(() => close());

const acceptSelling = async () => {
  await db.insert(userProfiles).values({ userId: "owner", hostTermsVersion: HOST_TERMS_VERSION, hostTermsAcceptedAt: NOW });
  await db.insert(hostPayoutAccounts).values({ userId: "owner", bankCode: "656", bankName: "Awash", accountName: "Tirunesh Dibaba", accountLast4: "4321", chapaSubaccountId: "sub-1" });
};

describe("changing the details of later dates", () => {
  it("leaves earlier dates and ones changed on their own alone, and changes what new dates start from", async () => {
    const moved = await on("2026-12-31");
    success(await saveEventEdit({ eventId: moved.id, hostId: "staff", input: { ...input, startsAt: at("2027-01-01", 20) }, now: NOW }));
    const result = success(await change("2026-12-29", { startsAt: at("2026-12-29", 19), capacity: 14 }));
    const rows = await dates();
    expect(rows.map((row) => [row.seriesDate, row.startsAt.toISOString(), row.capacity])).toEqual([
      ["2026-12-22", "2026-12-22T15:00:00.000Z", 10],
      ["2026-12-24", "2026-12-24T15:00:00.000Z", 10],
      ["2026-12-29", "2026-12-29T16:00:00.000Z", 14],
      ["2026-12-31", "2027-01-01T17:00:00.000Z", 10],
      ["2027-01-05", "2027-01-05T16:00:00.000Z", 14],
      ["2027-01-07", "2027-01-07T16:00:00.000Z", 14],
    ]);
    const all = await db.select().from(eventSeries);
    expect(all).toEqual([expect.objectContaining({ id: result.seriesId, startTime: "19:00:00", capacity: 14, maxDates: 6, visibility: "link" })]);
    expect(result).toMatchObject({ leftOverIn: null, guests: [] });
  });

  it("doesn't count saving the same details as a change of its own", async () => {
    const row = await on("2026-12-31");
    success(await saveEventEdit({ eventId: row.id, hostId: "staff", input: { ...input, startsAt: row.startsAt }, now: NOW }));
    expect((await on("2026-12-31")).seriesEditedAt).toBeNull();
    success(await saveEventEdit({ eventId: row.id, hostId: "staff", input: { ...input, startsAt: row.startsAt, title: "Finals" }, now: NOW }));
    expect((await on("2026-12-31")).seriesEditedAt).toEqual(NOW);
  });

  it("tells each guest once, with all their dates", async () => {
    await book("2026-12-24", "abebe");
    for (const date of ["2026-12-29", "2026-12-31", "2027-01-05"]) await book(date, "abebe");
    await book("2027-01-07", "sara");
    success(await change("2026-12-29", { startsAt: at("2026-12-29", 19) }));
    const told = await db.select().from(notifications).orderBy(asc(notifications.userId));
    expect(told.map(({ userId, kind }) => [userId, kind])).toEqual([["abebe", "event_changed"], ["sara", "event_changed"]]);
    expect(told[0].eventId).toBe((await on("2026-12-29")).id);
    expect(sent).toHaveLength(2);
    const [toAbebe] = sent.filter((message) => message.text.includes("Abebe"));
    expect(toAbebe.text).toMatch(/When:\n- .*Dec 29, 7:00 PM.*\n- .*Dec 31, 7:00 PM.*\n- .*Jan 5, 7:00 PM/);
  });

  it("changes nothing when one date can't, and says which", async () => {
    await book("2027-01-05", "abebe");
    expect(await change("2026-12-29", { priceSantim: 10_000, payment: "direct" })).toEqual({ ok: false, errors: { priceEtb: expect.stringMatching(/^On .*Jan.* 5.*: People have already booked at this price/) } });
    expect(new Set((await dates()).map((row) => row.priceSantim))).toEqual(new Set([0]));
    expect((await db.select().from(eventSeries))[0].priceSantim).toBe(0);
  });

  it("puts a start that has passed on the time, because the form has no day to change", async () => {
    expect(await change("2026-12-22", { startsAt: at("2026-12-22", 10) })).toEqual({ ok: false, errors: { time: expect.stringMatching(/at least 15 minutes/) } });
  });

  it("counts all the dates against a new host's cap, and has an admin check them together", async () => {
    await acceptSelling();
    const refused = await change("2026-12-22", { priceSantim: 10_000 });
    expect(refused).toEqual({ ok: false, errors: { capacity: expect.stringMatching(/6 dates/) } });
    const result = success(await change("2026-12-22", { priceSantim: 10_000, capacity: 5 }));
    expect(result.inReview).toEqual(["many-paid-events"]);
    expect(await db.select().from(notifications)).toEqual([expect.objectContaining({ userId: "owner", kind: "event_in_review" })]);
    expect(notifyOwner).toHaveBeenCalledTimes(1);
  });
});

describe("changing the days", () => {
  const mondays = { repeats: { ...repeats, weekdays: [1, 2], maxDates: 4 } };

  it("ends the old series, keeps the dates that fit, and leaves booked and changed ones for the partner", async () => {
    const [{ id: oldId }] = await db.select().from(eventSeries);
    const kept = await on("2027-01-05");
    await book("2026-12-31", "abebe");
    success(await saveEventEdit({ eventId: (await on("2027-01-07")).id, hostId: "staff", input: { ...input, startsAt: at("2027-01-07"), title: "Finals" }, now: NOW }));
    const result = success(await change("2026-12-29", {}, mondays));

    expect(result).toMatchObject({ leftOverIn: oldId, guests: [] });
    expect((await dates(oldId)).map((row) => row.seriesDate)).toEqual(["2026-12-22", "2026-12-24", "2026-12-31", "2027-01-07"]);
    expect((await dates(result.seriesId)).map((row) => row.seriesDate)).toEqual(["2026-12-29", "2027-01-04", "2027-01-05", "2027-01-11"]);
    expect((await on("2027-01-05")).id).toBe(kept.id);
    const [before] = await db.select().from(eventSeries).where(eq(eventSeries.id, oldId));
    expect(before).toMatchObject({ endsOn: "2026-12-28", maxDates: null });
    const left = await listLeftOverDates(db, { organizationId, seriesId: oldId, now: NOW });
    expect(left.map(({ startsAt, spotsTaken }) => [startsAt.toISOString(), spotsTaken])).toEqual([["2026-12-31T15:00:00.000Z", 1], ["2027-01-07T15:00:00.000Z", 0]]);
    expect(await change("2026-12-31")).toEqual({ ok: false, reason: "left-over" });
    // Moving one to another day is a change to that date alone, and cancelling it takes it off the list.
    success(await cancelEvent({ eventId: (await on("2026-12-31")).id, hostId: "staff", now: NOW }));
    expect(await listLeftOverDates(db, { organizationId, seriesId: oldId, now: NOW })).toHaveLength(1);
  });

  it("still counts booked dates that stay against a new host's cap", async () => {
    await acceptSelling();
    // Two dates of 25 spots are all a new host may have on sale.
    const pair = { priceSantim: 10_000, capacity: 25 };
    await db.delete(events).where(gt(events.seriesDate, "2026-12-24"));
    await db.update(events).set(pair);
    await db.update(eventSeries).set({ ...pair, maxDates: 2 });
    const wednesdays = { repeats: { ...repeats, weekdays: [3], maxDates: 2 } };
    await book("2026-12-24", "abebe");
    expect(await change("2026-12-22", pair, wednesdays)).toEqual({ ok: false, errors: { capacity: expect.stringMatching(/2 dates/) } });
    await db.update(bookings).set({ status: "cancelled", cancelledAt: NOW });
    success(await change("2026-12-22", pair, wednesdays));
  });

  it("removes a series that has nothing left", async () => {
    const result = success(await change("2026-12-22", {}, { repeats: { ...repeats, weekdays: [3] } }));
    expect((await db.select().from(eventSeries)).map((row) => row.id)).toEqual([result.seriesId]);
    expect((await dates()).map((row) => row.seriesDate)).toEqual(["2026-12-23", "2026-12-30", "2027-01-06", "2027-01-13", "2027-01-20", "2027-01-27"]);
  });

  it("doesn't bring back a cancelled date, and cancels those that only had a booking before or have a note", async () => {
    success(await cancelEvent({ eventId: (await on("2027-01-05")).id, hostId: "staff", now: NOW }));
    await book("2026-12-31", "abebe", { status: "cancelled", cancelledAt: NOW });
    await db.insert(eventNotes).values({ eventId: (await on("2027-01-07")).id, body: "Fix the lights first" });
    success(await change("2026-12-29", {}, mondays));
    expect((await on("2027-01-05")).cancelledAt).toEqual(NOW);
    expect((await on("2026-12-31")).cancelledAt).toEqual(NOW);
    expect((await on("2027-01-07")).cancelledAt).toEqual(NOW);
    expect(await db.select().from(events).where(eq(events.seriesDate, "2027-01-05"))).toHaveLength(1);
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("only ends the series sooner when just its end changed", async () => {
    const result = success(await change("2026-12-29", {}, { repeats: { ...repeats, maxDates: null, endsOn: "2026-12-31" } }));
    expect((await dates()).map((row) => row.seriesDate)).toEqual(["2026-12-22", "2026-12-24", "2026-12-29", "2026-12-31"]);
    expect(result.leftOverIn).toBeNull();
  });

  it("is the same series when the days are sent as they were", async () => {
    const [{ id }] = await db.select().from(eventSeries);
    expect(success(await change("2026-12-29", { title: "New name" }, { repeats: { ...repeats, weekdays: [4, 2], maxDates: 4 } })).seriesId).toBe(id);
    expect(await dates(id)).toHaveLength(6);
  });

  it("refuses new days while paused, switched off or when none fits, but not other changes", async () => {
    expect(await change("2026-12-29", {}, { repeats: { ...repeats, weekdays: [1], maxDates: null, endsOn: "2026-12-30" } })).toEqual({ ok: false, reason: "no-dates" });
    await db.update(featureFlags).set({ enabled: false }).where(eq(featureFlags.key, "recurring_events"));
    expect(await change("2026-12-29", {}, mondays)).toEqual({ ok: false, reason: "feature-disabled" });
    await db.update(organizations).set({ pausedAt: NOW }).where(eq(organizations.id, organizationId));
    expect(await change("2026-12-29", {}, mondays)).toEqual({ ok: false, reason: "paused" });
    expect(await dates()).toHaveLength(6);
    success(await change("2026-12-29", { title: "New name" }));
  });
});

describe("cancelling later dates", () => {
  it("cancels them with the ones changed on their own, ends the series and tells each guest once", async () => {
    const own = await on("2026-12-31");
    success(await saveEventEdit({ eventId: own.id, hostId: "staff", input: { ...input, startsAt: at("2026-12-31", 20) }, now: NOW }));
    await book("2026-12-24", "abebe");
    for (const date of ["2026-12-29", "2026-12-31"]) await book(date, "abebe");
    const paid = await book("2027-01-05", "abebe");
    await db.insert(payments).values({ txRef: "tx-1", eventId: paid.eventId, bookingId: paid.id, userId: "abebe", amountSantim: 10_000, spots: 1, status: "paid" });
    const [contact] = await db.insert(organizationContacts).values({ organizationId, name: "Almaz", phone: "+251911000000" }).returning();
    await book("2027-01-07", "sara", { userId: null, contactId: contact.id });

    const result = success(await cancelLaterEvents({ eventId: (await on("2026-12-29")).id, hostId: "staff", now: NOW }));
    expect(result.refundDue).toEqual(["tx-1"]);
    expect((await db.select().from(events).where(isNull(events.cancelledAt)).orderBy(asc(events.seriesDate))).map((row) => row.seriesDate)).toEqual(["2026-12-22", "2026-12-24"]);
    expect(await db.select().from(bookings).where(and(eq(bookings.status, "confirmed")))).toHaveLength(1);
    expect(await db.select().from(eventSeries)).toEqual([expect.objectContaining({ endsOn: "2026-12-28", maxDates: null })]);
    expect(await db.select().from(notifications)).toEqual([expect.objectContaining({ userId: "abebe", kind: "event_cancelled" })]);
    expect(sent).toHaveLength(1);
    expect(sent[0].text).toMatch(/your bookings are cancelled too[^]*Dec 29.*\n- .*Dec 31, 8:00 PM.*\n- .*Jan 5/);
    expect(sent[0].text).toContain("refunded");
    expect(reportError).toHaveBeenCalledTimes(1);
  });
});

describe("who can", () => {
  it("is only the partner's team, for a date that is still to come", async () => {
    const { id: eventId } = await on("2026-12-29");
    for (const hostId of ["other", "abebe"]) {
      expect(await cancelLaterEvents({ eventId, hostId, now: NOW })).toEqual({ ok: false, reason: "not-host" });
      expect(await saveLaterDatesEdit({ eventId, hostId, input, now: NOW })).toEqual({ ok: false, reason: "not-host" });
    }
    expect(await cancelLaterEvents({ eventId: "nope", hostId: "staff", now: NOW })).toEqual({ ok: false, reason: "not-host" });
    expect(await cancelLaterEvents({ eventId, hostId: "staff", now: at("2026-12-29", 19) })).toEqual({ ok: false, reason: "started" });
    success(await cancelEvent({ eventId, hostId: "staff", now: NOW }));
    expect(await change("2026-12-29")).toEqual({ ok: false, reason: "cancelled" });
  });

  it("locks the partner, then the series, then its dates in id order", async () => {
    const { id: eventId } = await on("2026-12-29");
    queries.length = 0;
    success(await cancelLaterEvents({ eventId, hostId: "staff", now: NOW }));
    const locks = queries.filter((query) => /for (update|share)$/.test(query));
    expect(locks.map((query) => /from "(\w+)"/.exec(query)?.[1])).toEqual(["organizations", "event_series", "events"]);
    expect(locks[2]).toMatch(/order by "events"."id" asc for update$/);
  });
});
