// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { Database } from "@/lib/db/client";
import { finishedSql, searchEvents } from "@/lib/events/queries";
import { hasFinished } from "@/lib/events/rules";
import { PAGE_SIZE } from "@/lib/pagination";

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
      (await searchEvents(db, { query, page: 1, now: NOW })).items.map((event) => event.title);

    expect(await titles("5-a-side bole")).toEqual(["Saturday 5-a-side"]);
    expect((await titles("KIRKOS")).sort()).toEqual(["Evening run", "Kazanchis futsal"]);
    expect(await titles("training")).toEqual(["Evening run"]);
    expect(await titles("kirkos bole")).toEqual([]);
  });

  it("finds an event by its type's Amharic name, the way Amharic readers see it", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Morning flow", kind: "Yoga", area: "Bole" }),
      sampleEvent({ title: "Sunday long run", kind: "Long run", area: "Kirkos" }),
    ]);

    const titles = async (query: string) =>
      (await searchEvents(db, { query, page: 1, now: NOW })).items.map((event) => event.title);

    expect(await titles("ዮጋ")).toEqual(["Morning flow"]);
    expect(await titles("ሩጫ kirkos")).toEqual(["Sunday long run"]);
    expect(await titles("ዮጋ kirkos")).toEqual([]);
  });

  it("leaves out cancelled events", async () => {
    await db.insert(events).values([
      sampleEvent({ title: "Cancelled kickabout", cancelledAt: NOW }),
      sampleEvent({ title: "Live kickabout" }),
    ]);
    expect((await searchEvents(db, { query: "kickabout", page: 1, now: NOW })).items.map((event) => event.title)).toEqual(["Live kickabout"]);
  });

  it("treats % and _ as plain characters", async () => {
    await db.insert(events).values([sampleEvent({ title: "Half price" }), sampleEvent({ title: "50% off" })]);
    const { items } = await searchEvents(db, { query: "%", page: 1, now: NOW });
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

    const { items } = await searchEvents(db, { query: "", page: 1, now: NOW });
    expect(items.map((event) => event.title)).toEqual(["Under way", "Tomorrow", "Next week"]);
  });

  it("pages through results on the server", async () => {
    const many = Array.from({ length: PAGE_SIZE + 3 }, (_, index) =>
      sampleEvent({ title: `Game ${String(index).padStart(2, "0")}`, startsAt: new Date(Date.UTC(2026, 11, 19, 0, index)) }),
    );
    await db.insert(events).values(many);

    const first = await searchEvents(db, { query: "game", page: 1, now: NOW });
    expect(first.items).toHaveLength(PAGE_SIZE);
    expect(first.hasNextPage).toBe(true);

    const second = await searchEvents(db, { query: "game", page: 2, now: NOW });
    expect(second.items.map((event) => event.title)).toEqual(["Game 20", "Game 21", "Game 22"]);
    expect(second.hasNextPage).toBe(false);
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
