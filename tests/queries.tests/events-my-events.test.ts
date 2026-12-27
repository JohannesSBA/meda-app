// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { bookings, events, type NewBookingRow, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { listMyEvents } from "@/lib/events/queries";
import { PAGE_SIZE } from "@/lib/pagination";

const NOW = new Date("2026-12-18T09:00:00Z");
const ME = "user-me";
const SOMEONE = "user-someone";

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
    organizerId: SOMEONE,
    ...overrides,
  };
}

describe("listMyEvents", () => {
  let db: Database;
  let close: () => Promise<void>;

  async function addEvent(overrides: Partial<NewEventRow> = {}): Promise<string> {
    const [row] = await db.insert(events).values(sampleEvent(overrides)).returning({ id: events.id });
    return row.id;
  }

  async function book(eventId: string, overrides: Partial<NewBookingRow> = {}) {
    await db.insert(bookings).values({ eventId, userId: ME, spots: 1, status: "confirmed", ...overrides });
  }

  const list = (page = 1) => listMyEvents(db, { userId: ME, page, now: NOW });

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, ME, SOMEONE);
  });

  beforeEach(async () => {
    await db.delete(bookings);
    await db.delete(events);
  });

  afterAll(async () => {
    await close();
  });

  it("lists events the person hosts and books, but not other people's", async () => {
    await addEvent({ title: "Mine", organizerId: ME });
    await book(await addEvent({ title: "Booked", startsAt: new Date("2026-12-20T13:00:00Z") }), { spots: 3 });
    await addEvent({ title: "Someone else's" });
    const theirs = await addEvent({ title: "Someone else booked" });
    await db.insert(bookings).values({ eventId: theirs, userId: SOMEONE, spots: 1 });

    const { items } = await list();
    expect(items.map((item) => [item.event.title, item.role])).toEqual([
      ["Mine", { kind: "hosting" }],
      ["Booked", expect.objectContaining({ kind: "booked", spots: 3, status: "confirmed" })],
    ]);
  });

  it("leaves out cancelled bookings and expired holds, and shows pending ones still held", async () => {
    await book(await addEvent({ title: "Cancelled" }), { status: "cancelled" });
    await book(await addEvent({ title: "Expired" }), { status: "pending", holdExpiresAt: new Date(NOW.getTime() - 1) });
    await book(await addEvent({ title: "Pending" }), { status: "pending", holdExpiresAt: new Date(NOW.getTime() + 60_000) });

    const { items } = await list();
    expect(items.map((item) => [item.event.title, item.role])).toEqual([
      ["Pending", expect.objectContaining({ kind: "booked", spots: 1, status: "pending" })],
    ]);
  });

  it("shows hosting when someone booked their own event", async () => {
    await book(await addEvent({ organizerId: ME }));
    const { items } = await list();
    expect(items.map((item) => item.role)).toEqual([{ kind: "hosting" }]);
  });

  it("puts upcoming events first, soonest first, then finished ones, latest first", async () => {
    for (const [title, startsAt] of [
      ["Last week", "2026-12-11T13:00:00Z"],
      ["Next week", "2026-12-25T13:00:00Z"],
      ["Yesterday", "2026-12-17T13:00:00Z"],
      ["Under way", "2026-12-18T08:30:00Z"],
      ["Tomorrow", "2026-12-19T13:00:00Z"],
    ] as const) {
      await addEvent({ title, startsAt: new Date(startsAt), organizerId: ME });
    }

    const { items } = await list();
    expect(items.map((item) => [item.event.title, item.isFinished])).toEqual([
      ["Under way", false],
      ["Tomorrow", false],
      ["Next week", false],
      ["Yesterday", true],
      ["Last week", true],
    ]);
  });

  it("pages through on the server", async () => {
    await db.insert(events).values(
      Array.from({ length: PAGE_SIZE + 2 }, (_, index) =>
        sampleEvent({ organizerId: ME, startsAt: new Date(Date.UTC(2026, 11, 20, 0, index)) }),
      ),
    );
    expect((await list(1)).items).toHaveLength(PAGE_SIZE);
    expect((await list(1)).hasNextPage).toBe(true);
    expect((await list(2)).items).toHaveLength(2);
    expect((await list(2)).hasNextPage).toBe(false);
  });

  it("refuses to run without a person", async () => {
    await expect(listMyEvents(db, { userId: "", page: 1, now: NOW })).rejects.toThrow(/signed-in person/);
  });

  it("can leave out finished and cancelled events before paging, so upcoming ones aren't pushed off the page", async () => {
    for (let index = 0; index < PAGE_SIZE; index += 1) {
      await addEvent({ title: `Cancelled ${index}`, organizerId: ME, startsAt: new Date("2026-12-19T10:00:00Z"), cancelledAt: NOW });
    }
    await addEvent({ title: "Finished", organizerId: ME, startsAt: new Date("2026-12-01T10:00:00Z") });
    await book(await addEvent({ title: "Booked later", startsAt: new Date("2026-12-25T13:00:00Z") }));

    const upcoming = await listMyEvents(db, { userId: ME, page: 1, now: NOW, upcomingOnly: true });
    expect(upcoming.items.map((item) => item.event.title)).toEqual(["Booked later"]);
    expect((await list()).items.some((item) => item.event.title === "Booked later")).toBe(false);
  });
});

describe("bookings table", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, ME, SOMEONE);
  });

  afterAll(async () => {
    await close();
  });

  it("allows one booking per person per event and at least one spot", async () => {
    const [event] = await db.insert(events).values(sampleEvent()).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: event.id, userId: ME, spots: 2 });

    await expect(db.insert(bookings).values({ eventId: event.id, userId: ME, spots: 1 })).rejects.toThrow();
    await expect(db.insert(bookings).values({ eventId: event.id, userId: SOMEONE, spots: 0 })).rejects.toThrow();
  });

  it("removes bookings with their event", async () => {
    const [event] = await db.insert(events).values(sampleEvent()).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: event.id, userId: SOMEONE, spots: 1 });
    await db.delete(events);
    expect(await db.select().from(bookings)).toEqual([]);
  });
});
