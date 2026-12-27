// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, eventSeries, featureFlags, organizationMembers, organizations, organizationSpaces, spaceClosures } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { NewEventInput } from "@/lib/events/new-event";
import { addClosure, addSpaceLike, findSpaceDetails, findVenuePlace, listSpaceHours, removeClosure, saveSpaceSetup, saveVenuePlace, saveWholeSpace } from "@/lib/organizations/space-setup";

/** A pitch's hours, rate and closures, and nothing placed on a closed one however it is made (MED-60). */

let db: Database;
let close: () => Promise<void>;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner: vi.fn() }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError: vi.fn() }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => undefined }));

const { cancelEvent, extendRunningSeries, hostEvent, saveEventEdit } = await import("@/lib/events/service");

const NOW = new Date("2026-12-22T12:00:00Z");
const game: NewEventInput = { title: "Office league", kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2026-12-24T15:00:00Z"), durationMinutes: 90, priceSantim: 0, payment: "online", capacity: 10 };
const repairs = { reason: "New turf", startsAt: new Date("2026-12-24T05:00:00Z"), endsAt: new Date("2026-12-25T15:00:00Z") };
let organizationId = "";
let near = "";
let theirs = "";

const host = (input: Partial<NewEventInput> = {}, extra: object = {}) => hostEvent({ host: { id: "staff" }, input: { ...game, spaceId: near, ...input }, now: NOW, asPartner: true, ...extra });
const details = () => findSpaceDetails(db, { organizationId, spaceId: near, now: NOW });

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await addPeople(db, "owner", "staff", "other");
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
  const rows = await db.insert(organizationSpaces).values([{ organizationId, name: "Near" }, { organizationId: other.id, name: "Theirs" }]).returning({ id: organizationSpaces.id });
  [near, theirs] = rows.map(({ id }) => id);
});
afterAll(() => close());

describe("the rate and opening hours", () => {
  const monday = { weekday: 1, opensMinute: 360, closesMinute: 1440 };

  it("are replaced as a whole", async () => {
    expect(await saveSpaceSetup(db, { ownerId: "owner", spaceId: near, setup: { hourlyRateSantim: 150_000, hours: [monday, { ...monday, weekday: 2 }] } })).toEqual({ ok: true });
    expect(await saveSpaceSetup(db, { ownerId: "owner", spaceId: near, setup: { hourlyRateSantim: null, hours: [{ ...monday, opensMinute: 480 }] } })).toEqual({ ok: true });
    expect(await details()).toMatchObject({ space: { hourlyRateSantim: null }, hours: [{ spaceId: near, weekday: 1, opensMinute: 480, closesMinute: 1440 }] });
  });

  it("are the owner's own to change and see", async () => {
    const setup = { hourlyRateSantim: 100, hours: [monday] };
    expect(await saveSpaceSetup(db, { ownerId: "staff", spaceId: near, setup })).toEqual({ ok: false, reason: "not-owner" });
    for (const spaceId of [theirs, "not-an-id"]) {
      expect(await saveSpaceSetup(db, { ownerId: "owner", spaceId, setup })).toEqual({ ok: false, reason: "gone" });
      expect(await findSpaceDetails(db, { organizationId, spaceId, now: NOW })).toBeNull();
    }
  });
});

describe("a pitch saved whole (MED-77)", () => {
  const setup = { hourlyRateSantim: 150_000, hours: [1, 2].map((weekday) => ({ weekday, opensMinute: 480, closesMinute: 1320 })) };
  const pitches = async () => {
    const rows = await db.select().from(organizationSpaces).where(eq(organizationSpaces.organizationId, organizationId));
    const hours = await listSpaceHours(db, rows.map(({ id }) => id));
    return Object.fromEntries(rows.map(({ id, name, hourlyRateSantim }) => [name, [hourlyRateSantim, hours.get(id)?.length ?? 0]]));
  };

  it("is added, or changed, with its name, rate and hours", async () => {
    expect(await saveWholeSpace(db, { ownerId: "owner", spaceId: null, name: "Far", setup })).toEqual({ ok: true });
    expect(await saveWholeSpace(db, { ownerId: "owner", spaceId: near, name: "Close by", setup: { ...setup, hours: [setup.hours[0]] } })).toEqual({ ok: true });
    expect(await pitches()).toEqual({ Far: [150_000, 2], "Close by": [150_000, 1] });
  });

  it("passes its rate and hours on to the next one", async () => {
    await saveSpaceSetup(db, { ownerId: "owner", spaceId: near, setup });
    expect(await addSpaceLike(db, { ownerId: "owner", spaceId: near, name: "Far" })).toEqual({ ok: true });
    expect(await pitches()).toEqual({ Near: [150_000, 2], Far: [150_000, 2] });
  });

  it("leaves nothing behind when it's refused", async () => {
    expect(await saveWholeSpace(db, { ownerId: "owner", spaceId: null, name: "NEAR", setup })).toEqual({ ok: false, reason: "name-used" });
    expect(await addSpaceLike(db, { ownerId: "owner", spaceId: near, name: "near" })).toEqual({ ok: false, reason: "name-used" });
    for (const spaceId of [theirs, "not-an-id"]) {
      expect(await addSpaceLike(db, { ownerId: "owner", spaceId, name: "Far" })).toEqual({ ok: false, reason: "gone" });
      expect(await saveWholeSpace(db, { ownerId: "owner", spaceId, name: "Far", setup })).toEqual({ ok: false, reason: "gone" });
    }
    expect(await saveWholeSpace(db, { ownerId: "staff", spaceId: null, name: "Far", setup })).toEqual({ ok: false, reason: "not-owner" });
    expect(await pitches()).toEqual({ Near: [null, 0] });
    await db.insert(organizationSpaces).values(Array.from({ length: 19 }, (_, index) => ({ organizationId, name: `Pitch ${index}` })));
    expect(await saveWholeSpace(db, { ownerId: "owner", spaceId: null, name: "Far", setup })).toEqual({ ok: false, reason: "too-many" });
    expect(await addSpaceLike(db, { ownerId: "owner", spaceId: near, name: "Far" })).toEqual({ ok: false, reason: "too-many" });
  });
});

describe("a closure", () => {
  const shut = (extra: object = {}) => addClosure(db, { ownerId: "owner", spaceId: near, closure: { ...repairs, ...extra } });

  it("keeps events off the pitch, new or moved, until it ends or is removed", async () => {
    const moved = await host({ startsAt: new Date("2026-12-30T15:00:00Z") });
    expect(await shut()).toEqual({ ok: true });
    const refused = { ok: false, errors: { spaceId: expect.stringMatching(/^Near is closed until Fri, Dec 25, 6:00.PM: New turf\. Pick another/) } };
    expect(await host()).toMatchObject(refused);
    expect(await saveEventEdit({ eventId: moved.ok ? moved.eventId : "", hostId: "staff", input: { ...game, spaceId: near }, now: NOW })).toMatchObject(refused);
    // One may start the moment it opens again.
    expect(await host({ startsAt: repairs.endsAt })).toMatchObject({ ok: true });
    const [closure] = (await details())!.closures;
    expect(await removeClosure(db, { ownerId: "owner", spaceId: near, closureId: closure.id })).toEqual({ ok: true });
    expect(await host()).toMatchObject({ ok: true });
  });

  it("is refused while an event or another closure is in the way", async () => {
    const event = await host();
    expect(await shut()).toEqual({ ok: false, reason: "taken", by: { title: "Office league", startsAt: game.startsAt, durationMinutes: 90, isRental: false } });
    if (event.ok) await cancelEvent({ eventId: event.eventId, hostId: "staff", now: NOW });
    expect(await shut()).toEqual({ ok: true });
    expect(await shut({ reason: "Again" })).toMatchObject({ ok: false, reason: "taken", by: { title: "New turf" } });
    expect(await shut({ startsAt: repairs.endsAt, endsAt: new Date("2026-12-26T15:00:00Z") })).toEqual({ ok: true });
  });

  it("leaves out a series date, which the daily job adds once the pitch is open", async () => {
    expect(await shut({ startsAt: new Date("2027-03-18T05:00:00Z"), endsAt: new Date("2027-03-18T20:00:00Z") })).toEqual({ ok: true });
    await host({}, { repeats: { repeats: "weekly", intervalWeeks: 1, weekdays: [4], monthWeek: null, startsOn: "2026-12-24", endsOn: null, maxDates: null } });
    const march = async () => (await db.select({ date: events.seriesDate }).from(events)).filter(({ date }) => date === "2027-03-18").length;
    const later = new Date("2026-12-25T12:00:00Z");
    await extendRunningSeries(later);
    expect(await march()).toBe(0);
    const [closure] = (await details())!.closures;
    await removeClosure(db, { ownerId: "owner", spaceId: near, closureId: closure.id });
    await extendRunningSeries(later);
    expect(await march()).toBe(1);
  });

  it("is the owner's to add and remove, on their own pitch", async () => {
    await shut();
    const [closure] = await db.select().from(spaceClosures);
    expect(await addClosure(db, { ownerId: "staff", spaceId: near, closure: repairs })).toEqual({ ok: false, reason: "not-owner" });
    expect(await addClosure(db, { ownerId: "owner", spaceId: theirs, closure: repairs })).toEqual({ ok: false, reason: "gone" });
    expect(await removeClosure(db, { ownerId: "staff", spaceId: near, closureId: closure.id })).toEqual({ ok: false, reason: "not-owner" });
    expect(await removeClosure(db, { ownerId: "other", spaceId: near, closureId: closure.id })).toEqual({ ok: false, reason: "gone" });
    // Naming their own pitch doesn't reach someone else's closure.
    await removeClosure(db, { ownerId: "other", spaceId: theirs, closureId: closure.id });
    expect(await db.$count(spaceClosures)).toBe(1);
  });

  it("is listed until it's over", async () => {
    await shut();
    expect((await findSpaceDetails(db, { organizationId, spaceId: near, now: repairs.endsAt }))!.closures).toEqual([]);
  });
});

it("suggests the latest event's place until the owner saves one", async () => {
  expect(await findVenuePlace(db, organizationId)).toBeNull();
  await host();
  expect(await findVenuePlace(db, organizationId)).toEqual({ area: "Bole", latitude: 8.99, longitude: 38.78, isSaved: false });
  const place = { area: "Sarbet", latitude: 9, longitude: 38.7 };
  expect(await saveVenuePlace(db, { ownerId: "staff", place })).toEqual({ ok: false });
  expect(await saveVenuePlace(db, { ownerId: "owner", place })).toEqual({ ok: true });
  expect(await findVenuePlace(db, organizationId)).toEqual({ ...place, isSaved: true });
});
