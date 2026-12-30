// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bookings, events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { NO_FILTERS, type EventFilters } from "@/lib/events/filters";
import { countGoing, finishedSql, searchEvents } from "@/lib/events/queries";
import { hasFinished } from "@/lib/events/rules";
import { EVENTS_BATCH } from "@/lib/events/cursor";

const NOW = new Date("2026-12-18T09:00:00Z");

function sampleEvent(overrides: Partial<NewEventRow> = {}): NewEventRow {
  return {
    title: "Saturday 5-a-side",
    kind: "Pickup game",
    venue: "Bole community pitch",
    area: "Bole",
    latitude: 8.9935,
    longitude: 38.7861,
    startsAt: new Date("2026-12-19T13:00:00Z"),
    durationMinutes: 90,
    priceSantim: 15000,
    capacity: 10,
    ...overrides,
  };
}

describe("searchEvents", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, "a", "b", "c", "d");
  });

  beforeEach(async () => {
    await db.delete(events);
  });

  afterAll(async () => {
    await close();
  });

  it("matches every word against the name, kind, venue and area", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Saturday 5-a-side", area: "Bole" }),
      sampleEvent({ title: "Kazanchis futsal", venue: "Kazanchis hall", area: "Kirkos" }),
      sampleEvent({ title: "Evening run", kind: "Training", venue: "Meskel Square", area: "Kirkos" }),
    ]);

    const titles = async (query: string) =>
      (await searchEvents(db, { query, now: NOW })).items.map((event) => event.title);

    expect(await titles("5-a-side bole")).toEqual(["Saturday 5-a-side"]);
    expect((await titles("KIRKOS")).sort()).toEqual(["Evening run", "Kazanchis futsal"]);
    expect(await titles("training")).toEqual(["Evening run"]);
    expect(await titles("kirkos bole")).toEqual([]);
  });

  it("finds events in and around a city, by where they are and not by what they're called", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "In Bole" }),
      sampleEvent({ title: "Addis runners in Adama", latitude: 8.55, longitude: 39.28 }),
    ]);
    const titles = async (city: EventFilters["city"]) => (await searchEvents(db, { query: "", filters: { ...NO_FILTERS, city }, now: NOW })).items.map((event) => event.title);
    expect(await titles("addis-ababa")).toEqual(["In Bole"]);
    expect(await titles("adama")).toEqual(["Addis runners in Adama"]);
    expect(await titles("harar")).toEqual([]);
  });

  it("counts the spots of confirmed bookings as people going", async () => {
    const [booked, empty] = await db.insert(events).values([sampleEvent(), sampleEvent()]).returning({ id: events.id });
    await db.insert(bookings).values([
      { eventId: booked.id, userId: "a", spots: 3, status: "confirmed" },
      { eventId: booked.id, userId: "b", spots: 2, status: "confirmed" },
      { eventId: booked.id, userId: "c", spots: 4, status: "cancelled" },
      { eventId: booked.id, userId: "d", spots: 1, status: "pending" },
    ]);
    expect(await countGoing(db, [booked.id, empty.id])).toEqual(new Map([[booked.id, 5]]));
    expect(await countGoing(db, [])).toEqual(new Map());
  });

  it("finds an event by its type's Amharic name, the way Amharic readers see it", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Morning flow", kind: "Yoga", area: "Bole" }),
      sampleEvent({ title: "Sunday long run", kind: "Long run", area: "Kirkos" }),
    ]);

    const titles = async (query: string) =>
      (await searchEvents(db, { query, now: NOW })).items.map((event) => event.title);

    expect(await titles("ዮጋ")).toEqual(["Morning flow"]);
    expect(await titles("ሩጫ kirkos")).toEqual(["Sunday long run"]);
    expect(await titles("ዮጋ kirkos")).toEqual([]);
  });

  it("leaves out cancelled events", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Cancelled kickabout", cancelledAt: NOW }),
      sampleEvent({ title: "Live kickabout" }),
    ]);
    expect((await searchEvents(db, { query: "kickabout", now: NOW })).items.map((event) => event.title)).toEqual(["Live kickabout"]);
  });

  it("treats % and _ as plain characters", async () => {
    await db.insert(events).values([sampleEvent({ title: "Half price" }), sampleEvent({ title: "50% off" })]);
    const { items } = await searchEvents(db, { query: "%", now: NOW });
    expect(items.map((event) => event.title)).toEqual(["50% off"]);
  });

  it("lists every event that hasn't finished, soonest first, when the query is empty", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Next week", startsAt: new Date("2026-12-25T13:00:00Z") }),
      sampleEvent({ title: "Finished", startsAt: new Date("2026-12-17T13:00:00Z") }),
      // Started 30 minutes ago and lasts 90: still on.
      sampleEvent({ title: "Under way", startsAt: new Date("2026-12-18T08:30:00Z") }),
      sampleEvent({ title: "Tomorrow", startsAt: new Date("2026-12-19T13:00:00Z") }),
    ]);

    const { items } = await searchEvents(db, { query: "", now: NOW });
    expect(items.map((event) => event.title)).toEqual(["Under way", "Tomorrow", "Next week"]);
  });

  it("continues after the last event it gave, even when an earlier one appears meanwhile", async () => {
    const many = Array.from({ length: EVENTS_BATCH + 3 }, (_, index) =>
      sampleEvent({ title: `Game ${String(index).padStart(2, "0")}`, startsAt: new Date(Date.UTC(2026, 11, 19, 0, index)) }),
    );
    await db.insert(events).values(many);

    const first = await searchEvents(db, { query: "game", now: NOW });
    expect(first.items).toHaveLength(EVENTS_BATCH);
    await db.insert(events).values(sampleEvent({ title: "New game", startsAt: new Date("2026-12-18T12:00:00Z") }));

    const second = await searchEvents(db, { query: "game", after: first.next, now: NOW });
    expect(second.items.map((event) => event.title)).toEqual(["Game 24", "Game 25", "Game 26"]);
    expect(second.next).toBeNull();
  });

  it("narrows by type or category, day, price and spots left, together with the search words", async () => {
    const rows = await db
      .insert(events)
      .values([
        sampleEvent({ title: "Bole run", kind: "Group run", priceSantim: 0, startsAt: new Date("2026-12-19T04:00:00Z") }),
        sampleEvent({ title: "Bole race", kind: "Race", priceSantim: 20000, startsAt: new Date("2026-12-20T04:00:00Z") }),
        sampleEvent({ title: "Bole track", kind: "Track session", priceSantim: 50000, startsAt: new Date("2026-12-23T04:00:00Z") }),
        sampleEvent({ title: "Full Bole run", kind: "Group run", priceSantim: 0, capacity: 2, startsAt: new Date("2026-12-19T05:00:00Z") }),
        sampleEvent({ title: "Bole futsal", priceSantim: 0, startsAt: new Date("2026-12-18T15:00:00Z") }),
      ])
      .returning({ id: events.id, title: events.title });
    const full = rows.find((row) => row.title === "Full Bole run")!;
    await db.insert(bookings).values({ eventId: full.id, userId: "a", spots: 2, status: "confirmed" });

    const titles = async (filters: Partial<EventFilters>, query = "bole") =>
      (await searchEvents(db, { query, now: NOW, filters: { ...NO_FILTERS, ...filters } })).items.map((event) => event.title);

    expect(await titles({ kind: { category: "running" } })).toEqual(["Bole run", "Full Bole run", "Bole race", "Bole track"]);
    expect(await titles({ kind: { kind: "Race" } })).toEqual(["Bole race"]);
    expect(await titles({ when: "today" })).toEqual(["Bole futsal"]);
    expect(await titles({ when: "weekend" })).toEqual(["Bole run", "Full Bole run", "Bole race"]);
    expect(await titles({ when: { date: "2026-12-23" } })).toEqual(["Bole track"]);
    expect(await titles({ price: "free" })).toEqual(["Bole futsal", "Bole run", "Full Bole run"]);
    expect(await titles({ price: { maxEtb: 200 } })).toEqual(["Bole futsal", "Bole run", "Full Bole run", "Bole race"]);
    expect(await titles({ kind: { category: "running" }, price: "free", hasSpots: true })).toEqual(["Bole run"]);
    expect(await titles({ kind: { category: "running" } }, "track")).toEqual(["Bole track"]);
  });
});

describe("finishedSql", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });

  afterAll(async () => {
    await close();
  });

  it("agrees with hasFinished at, just before and just after the end", async () => {
    await db.delete(events);
    const [row] = await db.insert(events).values(sampleEvent()).returning();
    // The sample event runs 13:00–14:30 UTC.
    for (const at of ["2026-12-19T12:00:00Z", "2026-12-19T14:29:59Z", "2026-12-19T14:30:00Z", "2026-12-19T15:00:00Z"]) {
      const now = new Date(at);
      const [{ finished }] = await db.select({ finished: finishedSql(now) }).from(events);
      expect(finished, at).toBe(hasFinished(row, now));
    }
  });
});
