// @vitest-environment node
import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, eventSeries, featureFlags, organizationMembers, organizations, organizationSpaces } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { NewEventInput } from "@/lib/events/new-event";
import { SPACE_LIMITS } from "@/lib/organizations/space-rules";
import { addSpace, listSpaces, renameSpace, restoreSpace, retireSpace } from "@/lib/organizations/spaces";
import type { SeriesPattern } from "@/lib/series/rules";

/** A partner's pitches, and one never holding two events at once however they are made (MED-58). */

let db: Database;
let close: () => Promise<void>;
const queries: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner: vi.fn() }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError: vi.fn() }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => undefined }));

const { cancelEvent, cancelLaterEvents, extendRunningSeries, hostEvent, loadManageView, saveEventEdit, saveLaterDatesEdit } = await import("@/lib/events/service");
const { loadWorkspaceSeries } = await import("@/lib/organizations/workspace");

// A Tuesday, 15:00 in Addis Ababa.
const NOW = new Date("2026-12-22T12:00:00Z");
const at = (day: string, hour = 18) => new Date(`${day}T${String(hour - 3).padStart(2, "0")}:00:00Z`);
const game: NewEventInput = { title: "Office league", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: at("2026-12-24"), durationMinutes: 90, priceSantim: 0, payment: "online", capacity: 10 };
const thursdays: SeriesPattern = { repeats: "weekly", intervalWeeks: 1, weekdays: [4], monthWeek: null, startsOn: "2026-12-24", endsOn: null, maxDates: 4 };
let organizationId = "";
let near = "";
let far = "";
let theirs = "";

const host = (input: Partial<NewEventInput> = {}, extra: object = {}) => hostEvent({ host: { id: "staff" }, input: { ...game, spaceId: near, ...input }, now: NOW, asPartner: true, ...extra });
const add = async (input: Partial<NewEventInput> = {}, extra: object = {}) => {
  const result = await host(input, extra);
  if (!result.ok) throw new Error(JSON.stringify(result));
  return result.eventId;
};
const edit = (eventId: string, input: Partial<NewEventInput>) => saveEventEdit({ eventId, hostId: "staff", input: { ...game, spaceId: near, ...input }, now: NOW });
const allEvents = () => db.select().from(events).orderBy(asc(events.startsAt), asc(events.title));
const taken = (name: string, by: string) => ({ spaceId: expect.stringMatching(new RegExp(`^${name} is taken by ${by}: .+ Pick another`)) });

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true, onQuery: (query) => void queries.push(query) }));
  await addPeople(db, "owner", "staff", "other", "regular", "guest");
  await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "recurring_events"));
});
beforeEach(async () => {
  await db.delete(events);
  await db.delete(eventSeries);
  await db.delete(organizations);
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other", organizationId: other.id, role: "owner" },
  ]);
  const rows = await db.insert(organizationSpaces).values([{ organizationId, name: "Near" }, { organizationId, name: "Far" }, { organizationId: other.id, name: "Theirs" }]).returning({ id: organizationSpaces.id });
  [near, far, theirs] = rows.map(({ id }) => id);
});
afterAll(() => close());

describe("the list of pitches", () => {
  const names = async () => (await listSpaces(db, organizationId)).map((space) => space.name);

  it("is the owner's to add to, rename, retire and use again", async () => {
    expect(await addSpace(db, { ownerId: "owner", name: "Hall" })).toEqual({ ok: true });
    expect(await renameSpace(db, { ownerId: "owner", spaceId: near, name: "Pitch 1" })).toEqual({ ok: true });
    expect(await retireSpace(db, { ownerId: "owner", spaceId: far, now: NOW })).toEqual({ ok: true });
    expect(await names()).toEqual(["Hall", "Pitch 1", "Far"]);
    expect(await restoreSpace(db, { ownerId: "owner", spaceId: far })).toEqual({ ok: true });
    expect(await names()).toEqual(["Far", "Hall", "Pitch 1"]);
  });

  it("refuses staff, other partners, names used twice and too many", async () => {
    for (const ownerId of ["staff", "regular"]) expect(await addSpace(db, { ownerId, name: "Hall" })).toEqual({ ok: false, reason: "not-owner" });
    for (const spaceId of [near, "not-an-id"]) {
      expect(await renameSpace(db, { ownerId: "other", spaceId, name: "Mine" })).toEqual({ ok: false, reason: "gone" });
      expect(await retireSpace(db, { ownerId: "other", spaceId, now: NOW })).toEqual({ ok: false, reason: "gone" });
    }
    expect(await addSpace(db, { ownerId: "owner", name: "NEAR" })).toEqual({ ok: false, reason: "name-used" });
    expect(await renameSpace(db, { ownerId: "owner", spaceId: far, name: "near" })).toEqual({ ok: false, reason: "name-used" });
    expect(await names()).toEqual(["Far", "Near"]);
    for (let count = 2; count < SPACE_LIMITS.count; count += 1) await addSpace(db, { ownerId: "owner", name: `Pitch ${count}` });
    expect(await addSpace(db, { ownerId: "owner", name: "One more" })).toEqual({ ok: false, reason: "too-many" });
  });

  it("keeps a pitch until nothing is coming up on it, and then takes it off its series", async () => {
    const eventId = await add();
    await add({ startsAt: at("2026-12-25") }, { repeats: { ...thursdays, startsOn: "2026-12-25", weekdays: [5], maxDates: 2 } });
    expect(await retireSpace(db, { ownerId: "owner", spaceId: near, now: NOW })).toEqual({ ok: false, reason: "in-use", upcoming: 3 });
    await cancelEvent({ eventId, hostId: "staff", now: NOW });
    const over = new Date("2027-02-01T12:00:00Z");
    expect(await retireSpace(db, { ownerId: "owner", spaceId: near, now: over })).toEqual({ ok: true });
    expect((await db.select().from(eventSeries)).map((series) => series.spaceId)).toEqual([null]);
    // Past events still say where they were.
    expect((await allEvents()).map((event) => event.spaceId)).toEqual([near, near, near]);
  });
});

describe("two events on one pitch", () => {
  it("refuses an overlapping one, and allows another pitch, no pitch or the next hour", async () => {
    await add();
    expect(await host({ title: "Late", startsAt: at("2026-12-24", 19) })).toEqual({ ok: false, reason: "space-taken", errors: { spaceId: "Near is taken by Office league: Thu, Dec 24, 6:00 – 7:30 PM. Pick another time or place.".replace(/6:00 – 7:30 PM/, "6:00\u2009–\u20097:30\u202fPM") } });
    expect(await allEvents()).toHaveLength(1);
    await add({ spaceId: far });
    await add({ spaceId: null });
    await add({ spaceId: undefined });
    await add({ startsAt: new Date(at("2026-12-24").getTime() + 90 * 60_000) });
    expect((await allEvents()).map((event) => event.spaceId)).toEqual(expect.arrayContaining([near, far, null, null, near]));
  });

  it("holds the pitch while it looks, so two people saving at once can't both get it", async () => {
    queries.length = 0;
    const results = await Promise.all([host(), host({ title: "Same moment" }), host({ title: "Me too" })]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    const lock = queries.findIndex((query) => /from "organization_spaces".*for update/.test(query));
    const look = queries.findIndex((query) => /from "events".*"space_id" = /.test(query));
    expect(lock).toBeGreaterThan(-1);
    expect(look).toBeGreaterThan(lock);
  });

  it("frees the time when an event is cancelled", async () => {
    const eventId = await add();
    await cancelEvent({ eventId, hostId: "staff", now: NOW });
    expect(await host()).toMatchObject({ ok: true });
  });

  it("refuses a pitch that is retired, another partner's, or on a regular host's event", async () => {
    const gone = { ok: false, errors: { spaceId: "That pitch or room is no longer in use. Pick another one." } };
    await retireSpace(db, { ownerId: "owner", spaceId: far, now: NOW });
    for (const spaceId of [far, theirs, randomUUID()]) expect(await host({ spaceId })).toMatchObject(gone);
    expect(await hostEvent({ host: { id: "regular" }, input: { ...game, spaceId: near }, now: NOW })).toMatchObject(gone);
    const [event] = await db.insert(events).values({ ...game, organizerId: "regular" }).returning();
    await expect(db.update(events).set({ spaceId: near }).where(eq(events.id, event.id))).rejects.toThrow();
    const own = await add({ spaceId: null });
    await expect(db.update(events).set({ spaceId: theirs }).where(eq(events.id, own))).rejects.toThrow();
  });
});

describe("changing an event", () => {
  it("can't move onto another one, by time, length or pitch, but keeps its own place", async () => {
    await add({ title: "Early" });
    const late = await add({ title: "Late", startsAt: at("2026-12-24", 20) });
    expect(await edit(late, { startsAt: at("2026-12-24", 19) })).toEqual({ ok: false, errors: taken("Near", "Early") });
    const elsewhere = await add({ title: "Elsewhere", spaceId: far });
    expect(await edit(elsewhere, {})).toEqual({ ok: false, errors: taken("Near", "Early") });
    const early = (await allEvents()).find((event) => event.title === "Early")!;
    expect(await edit(early.id, { durationMinutes: 180 })).toEqual({ ok: false, errors: taken("Near", "Late") });
    expect(await edit(early.id, { durationMinutes: 120 })).toMatchObject({ ok: true });
    // A form that doesn't ask leaves it on its pitch, and still can't move it onto another event.
    expect(await edit(late, { spaceId: undefined, startsAt: at("2026-12-24", 19) })).toMatchObject({ ok: false });
    expect(await edit(late, { spaceId: null, startsAt: at("2026-12-24", 19) })).toMatchObject({ ok: true });
    expect((await loadManageView({ eventId: late, hostId: "staff", now: NOW }))?.spaces.map((space) => space.name)).toEqual(["Far", "Near"]);
  });
});

describe("a recurring event", () => {
  const later = (eventId: string, input: Partial<NewEventInput>, repeats?: SeriesPattern) => saveLaterDatesEdit({ eventId, hostId: "staff", input: { ...game, spaceId: near, ...input }, repeats, now: NOW });

  it("takes its pitch on every date, or isn't added at all", async () => {
    await add({ title: "Cup", startsAt: at("2027-01-07", 19) });
    expect(await host({}, { repeats: thursdays })).toMatchObject({ ok: false, reason: "space-taken", errors: taken("Near", "Cup") });
    expect(await allEvents()).toHaveLength(1);
    expect(await db.select().from(eventSeries)).toEqual([]);
    await add({ spaceId: far }, { repeats: thursdays });
    expect((await allEvents()).filter((event) => event.seriesId).map((event) => event.spaceId)).toEqual([far, far, far, far]);
    expect(await db.select().from(eventSeries)).toEqual([expect.objectContaining({ spaceId: far })]);
  });

  it("moves its later dates only when all of them fit", async () => {
    const eventId = await add({}, { repeats: thursdays });
    const cup = await add({ title: "Cup", startsAt: at("2027-01-07", 20) });
    const before = await allEvents();
    expect(await later(eventId, { startsAt: at("2026-12-24", 19) })).toEqual({ ok: false, errors: taken("Near", "Cup") });
    expect(await allEvents()).toEqual(before);
    // Half an hour later overlaps only its own old times.
    expect(await later(eventId, { startsAt: new Date(at("2026-12-24").getTime() + 30 * 60_000) })).toMatchObject({ ok: true });
    await cancelEvent({ eventId: cup, hostId: "staff", now: NOW });
    expect(await later(eventId, { startsAt: at("2026-12-24", 20), spaceId: far })).toMatchObject({ ok: true });
    expect((await allEvents()).filter((event) => event.seriesId).map((event) => event.spaceId)).toEqual([far, far, far, far]);
  });

  it("can't put new days on a taken pitch, nor a date where another of its own is", async () => {
    const eventId = await add({}, { repeats: thursdays });
    await add({ title: "Cup", startsAt: at("2026-12-29") });
    expect(await later(eventId, {}, { ...thursdays, weekdays: [2, 4] })).toEqual({ ok: false, errors: taken("Near", "Cup") });
    // The first date moves onto the day of the second.
    expect(await later(eventId, { startsAt: at("2026-12-31") })).toEqual({ ok: false, errors: taken("Near", "Office league") });
  });

  it("frees every later date when cancelled", async () => {
    const eventId = await add({}, { repeats: thursdays });
    await cancelLaterEvents({ eventId, hostId: "staff", now: NOW });
    expect(await host({}, { repeats: thursdays })).toMatchObject({ ok: true });
  });

  it("gets no date from the daily job while its pitch is taken, says so, and gets it once it's free", async () => {
    const eventId = await add({}, { repeats: { ...thursdays, maxDates: null } });
    const [{ seriesId }] = (await allEvents()).filter((event) => event.id === eventId);
    const nextWeek = new Date("2026-12-29T12:00:00Z");
    const newDate = "2027-03-18";
    const cup = await add({ title: "Cup", startsAt: at(newDate, 19) });
    const blocked = async (now: Date) => (await loadWorkspaceSeries({ organizationId, seriesId: seriesId!, now }))?.blocked.map((clash) => [clash.slot.startsAt, clash.with.title]);
    expect(await blocked(NOW)).toEqual([]);
    expect(await extendRunningSeries(nextWeek)).toEqual({ added: 0, waiting: 1, failed: 0 });
    expect(await blocked(nextWeek)).toEqual([[at(newDate), "Cup"]]);
    // A week on, the date after it is added all the same.
    expect(await extendRunningSeries(new Date("2027-01-05T12:00:00Z"))).toEqual({ added: 1, waiting: 1, failed: 0 });
    await cancelEvent({ eventId: cup, hostId: "staff", now: nextWeek });
    expect(await extendRunningSeries(new Date("2027-01-05T12:00:00Z"))).toEqual({ added: 1, waiting: 0, failed: 0 });
    expect((await allEvents()).filter((event) => event.seriesDate === newDate)).toEqual([expect.objectContaining({ spaceId: near })]);
  });
});

it("rents out a whole pitch as a private event with one booking", async () => {
  const { bookByHand } = await import("@/lib/bookings/service");
  const eventId = await add({ title: "Kebede's team", capacity: 14 }, { visibility: "private" });
  expect(await bookByHand({ eventId, actorId: "staff", contact: { name: "Kebede", phone: null, email: null, notes: null }, spots: 14, now: NOW })).toMatchObject({ ok: true });
  expect(await db.select().from(bookings)).toEqual([expect.objectContaining({ eventId, spots: 14, status: "confirmed" })]);
  expect(await host({ title: "Someone else" })).toMatchObject({ ok: false, reason: "space-taken" });
});
