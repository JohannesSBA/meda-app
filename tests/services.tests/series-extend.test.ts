// @vitest-environment node
import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { accountBans, bookings, events, eventSeries, featureFlags, hostPayoutAccounts, notifications, organizationMembers, organizations, userProfiles, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import { NO_FILTERS } from "@/lib/events/filters";
import type { NewEventInput } from "@/lib/events/new-event";
import { listEventsInArea, listHappeningSoon, listOtherDates, searchEvents } from "@/lib/events/queries";
import { HOST_TERMS_VERSION } from "@/lib/hosts/terms";
import type { SeriesPattern } from "@/lib/series/rules";

/** The daily job that keeps series filled ahead, and lists that show one date of each (MED-55). */

const SECRET = "c".repeat(40);
let db: Database;
let close: () => Promise<void>;
const queries: string[] = [];
const reportError = vi.fn();
const notifyOwner = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => undefined }));

const { cancelEvent, extendRunningSeries, hostEvent } = await import("@/lib/events/service");
const { GET } = await import("@/app/api/cron/extend-series/route");

// A Tuesday, 15:00 in Addis Ababa.
const NOW = new Date("2026-12-22T12:00:00Z");
const days = (count: number) => new Date(NOW.getTime() + count * 24 * 60 * 60 * 1000);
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
const tuesdays: SeriesPattern = { repeats: "weekly", intervalWeeks: 1, weekdays: [2], monthWeek: null, startsOn: "2026-12-22", endsOn: null, maxDates: null };
let organizationId = "";

const host = async (extra: object = {}) => {
  const result = await hostEvent({ host: { id: "owner" }, input, now: NOW, asPartner: true, visibility: "public", repeats: tuesdays, ...extra });
  if (!result.ok) throw new Error(result.reason);
  return result.eventId;
};
const seriesDays = async () => (await db.select({ date: events.seriesDate }).from(events).orderBy(asc(events.seriesDate))).map((row) => row.date);

beforeAll(async () => {
  vi.stubEnv("CRON_SECRET", SECRET);
  ({ db, close } = await createTestDb({ enableChapa: true, onQuery: (query) => void queries.push(query) }));
});
beforeEach(async () => {
  vi.clearAllMocks();
  await db.delete(events);
  await db.delete(eventSeries);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, person("owner", "Tirunesh Dibaba"), "guest");
  const [{ id }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
  organizationId = id;
  await db.insert(organizationMembers).values({ userId: "owner", organizationId, role: "owner" });
  await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "recurring_events"));
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await close();
});

describe("the daily job", () => {
  it("adds the dates that came within 12 weeks, and nothing when run again", async () => {
    await host();
    expect(await seriesDays()).toHaveLength(13);
    expect(await extendRunningSeries(NOW)).toEqual({ added: 0, waiting: 0, failed: 0 });
    expect(await extendRunningSeries(days(14))).toEqual({ added: 2, waiting: 0, failed: 0 });
    expect((await seriesDays()).slice(-3)).toEqual(["2027-03-16", "2027-03-23", "2027-03-30"]);
    expect(await extendRunningSeries(days(14))).toEqual({ added: 0, waiting: 0, failed: 0 });
    const [last] = await db.select().from(events).where(eq(events.seriesDate, "2027-03-30"));
    expect(last).toMatchObject({ title: input.title, organizationId, organizerId: "owner", visibility: "public", startsAt: new Date("2027-03-30T15:00:00Z") });
  });

  it("doesn't bring back a cancelled date, or add one that has passed", async () => {
    const eventId = await host();
    await cancelEvent({ eventId, hostId: "owner", now: NOW });
    await db.delete(events).where(eq(events.seriesDate, "2026-12-29"));
    await extendRunningSeries(days(8));
    const all = await seriesDays();
    expect(all.filter((date) => date === "2026-12-22")).toHaveLength(1);
    expect(all).not.toContain("2026-12-29");
  });

  it("stops where the series ends", async () => {
    await host({ repeats: { ...tuesdays, endsOn: "2027-03-23" } });
    await host({ repeats: { ...tuesdays, maxDates: 14 }, input: { ...input, title: "Counted" } });
    expect(await extendRunningSeries(days(60))).toMatchObject({ added: 2 });
    expect(await extendRunningSeries(days(120))).toMatchObject({ added: 0 });
  });

  it("skips a partner that is paused, without an owner or with a banned one, and does nothing while switched off", async () => {
    await host();
    const nothing = { added: 0, waiting: 0, failed: 0 };
    await db.update(organizations).set({ pausedAt: NOW });
    expect(await extendRunningSeries(days(7))).toEqual(nothing);
    await db.update(organizations).set({ pausedAt: null });
    await db.insert(accountBans).values({ userId: "owner", reason: "Fraud", bannedBy: "admin", bannedAt: NOW });
    expect(await extendRunningSeries(days(7))).toEqual(nothing);
    await db.delete(accountBans);
    await db.update(featureFlags).set({ enabled: false }).where(eq(featureFlags.key, "recurring_events"));
    expect(await extendRunningSeries(days(7))).toEqual(nothing);
    await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "recurring_events"));
    await db.delete(organizationMembers);
    expect(await extendRunningSeries(days(7))).toEqual(nothing);
    await db.insert(organizationMembers).values({ userId: "owner", organizationId, role: "owner" });
    expect(await extendRunningSeries(days(7))).toEqual({ ...nothing, added: 1 });
  });

  it("puts on sale only what a new host may, and has an admin check it", async () => {
    await db.insert(userProfiles).values({ userId: "owner", hostTermsVersion: HOST_TERMS_VERSION, hostTermsAcceptedAt: NOW });
    await db.insert(hostPayoutAccounts).values({ userId: "owner", bankCode: "656", bankName: "Awash", accountName: "Tirunesh Dibaba", accountLast4: "4321", chapaSubaccountId: "sub-1" });
    await host({ input: { ...input, priceSantim: 10_000, capacity: 5 }, repeats: { ...tuesdays, maxDates: 4 } });
    // Four dates of 5 spots are on sale, and a new host may have 50 on sale.
    await db.update(eventSeries).set({ maxDates: null, capacity: 20 });
    notifyOwner.mockClear();
    await db.delete(notifications);
    expect(await extendRunningSeries(NOW)).toEqual({ added: 1, waiting: 8, failed: 0 });
    expect(await seriesDays()).toEqual(["2026-12-22", "2026-12-29", "2027-01-05", "2027-01-12", "2027-01-19"]);
    expect((await db.select().from(events).where(eq(events.seriesDate, "2027-01-19")))[0].reviewHeldAt).toEqual(NOW);
    expect(await db.select().from(notifications)).toEqual([expect.objectContaining({ userId: "owner", kind: "event_in_review" })]);
    expect(notifyOwner).toHaveBeenCalledTimes(1);
  });

  it("reports a series that fails and goes on with the others", async () => {
    await host();
    await host({ input: { ...input, title: "Broken" } });
    // Stands in for whatever could stop one series from being saved.
    await db.execute("create function refuse() returns trigger language plpgsql as $$ begin if new.title = 'Broken' then raise exception 'no'; end if; return new; end $$");
    await db.execute("create trigger refuse before insert on events for each row execute function refuse()");
    try {
      expect(await extendRunningSeries(days(7))).toEqual({ added: 1, waiting: 0, failed: 1 });
    } finally {
      await db.execute("drop function refuse() cascade");
    }
    expect(reportError).toHaveBeenCalledTimes(1);
  });

  it("locks the partner, then the series", async () => {
    await host();
    queries.length = 0;
    await extendRunningSeries(days(7));
    const locks = queries.filter((query) => /for (update|share)$/.test(query));
    expect(locks.map((query) => /from "(\w+)"/.exec(query)?.[1])).toEqual(["organizations", "event_series"]);
  });

  it("answers only the scheduler", async () => {
    const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/extend-series", { headers: authorization ? { authorization } : {} }));
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ added: 0, waiting: 0, failed: 0 });
  });
});

describe("public lists", () => {
  const area = { south: 8, north: 10, west: 38, east: 39 };
  const search = async (options: object = {}) => (await searchEvents(db, { query: "", now: NOW, ...options })).items;

  beforeEach(async () => {
    await host({ repeats: { ...tuesdays, weekdays: [2, 6] } });
    await host({ repeats: undefined, input: { ...input, title: "One-off", startsAt: new Date("2026-12-23T15:00:00Z") } });
  });

  it("show the next date of a series once, in search, on the map and in what's happening soon", async () => {
    const expected = [[input.title, "2026-12-22"], ["One-off", "2026-12-23"]];
    const shown = (rows: { title: string; startsAt: Date }[]) => rows.map((row) => [row.title, row.startsAt.toISOString().slice(0, 10)]);
    expect(shown(await search())).toEqual(expected);
    expect(shown(await listEventsInArea(db, { bounds: area, now: NOW, limit: 50 }))).toEqual(expected);
    expect(shown((await listHappeningSoon(db, { userId: "guest", now: NOW, limit: 50 })).map((row) => row.event))).toEqual(expected);
  });

  it("don't show a later date on the next page", async () => {
    const [first] = await search();
    expect((await search({ after: { startsAt: first.startsAt, id: first.id } })).map((row) => row.title)).toEqual(["One-off"]);
  });

  it("show the next date that matches: the weekend one, or the next when one is cancelled or already booked", async () => {
    const weekend = await search({ filters: { ...NO_FILTERS, when: "weekend" } });
    expect(weekend.map((row) => row.seriesDate)).toEqual(["2026-12-26"]);
    const [next] = await search();
    await db.insert(bookings).values({ eventId: next.id, userId: "guest", spots: 1, status: "confirmed" });
    const soon = await listHappeningSoon(db, { userId: "guest", now: NOW, limit: 50 });
    expect(soon.map((row) => row.event.seriesDate)).toEqual([null, "2026-12-26"]);
    await cancelEvent({ eventId: next.id, hostId: "owner", now: NOW });
    expect((await search()).map((row) => row.seriesDate)).toEqual([null, "2026-12-26"]);
  });

  it("leave the other dates to the event's page, without hidden or cancelled ones", async () => {
    const [next] = await search();
    await db.update(events).set({ visibility: "link" }).where(eq(events.seriesDate, "2026-12-26"));
    await db.update(events).set({ cancelledAt: NOW }).where(eq(events.seriesDate, "2026-12-29"));
    const others = await listOtherDates(db, { seriesId: next.seriesId as string, eventId: next.id, now: NOW });
    expect(others.map((row) => row.startsAt.toISOString().slice(0, 10))).toEqual(["2027-01-02", "2027-01-05", "2027-01-09", "2027-01-12", "2027-01-16", "2027-01-19"]);
  });
});
