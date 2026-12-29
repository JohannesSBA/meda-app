// @vitest-environment node
import { getTableColumns, getTableName, inArray, is, SQL } from "drizzle-orm";
import { PgTable, type PgColumn } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/lib/db/schema";
import { person } from "@/tests/support/test-people";
import { assertLocalDatabase, seedDatabase } from "@/lib/db/seeds";
import { eventId } from "@/lib/db/seeds/events";
import { partnerId } from "@/lib/db/seeds/partners";
import { createTestDb } from "@/tests/support/test-db";
import { isLiveBooking } from "@/lib/bookings/rules";
import type { EventRow } from "@/lib/db/schema";
import type { EventBatch, EventCursor } from "@/lib/events/cursor";
import { searchEvents } from "@/lib/events/queries";
import { closureSlot, findClashes } from "@/lib/organizations/space-rules";
import { detectPictureType } from "@/lib/profile/picture-rules";

const NOW = new Date("2027-01-15T09:00:00Z");

/** Columns that can only hold their default, and why. */
const DEFAULT_ONLY_COLUMNS = new Map([["payments.currency", "Meda only takes birr"]]);

let test: Awaited<ReturnType<typeof createTestDb>>;

beforeAll(async () => {
  test = await createTestDb();
  await seedDatabase(test.db, NOW);
});
afterAll(() => test.close());

/** Obsolete columns and tables are out of use, so they need no test data (docs/releasing.md). */
const inUse = ([key]: [string, unknown]) => !key.startsWith("obsolete");

const tables = Object.entries(schema as Record<string, unknown>).filter(inUse).map(([, value]) => value).filter((value): value is PgTable => is(value, PgTable));

/** What is missing from a column's seeded values, or null when they show it in use. */
function gapIn(column: PgColumn, values: readonly unknown[]): string | null {
  const used = values.filter((value) => value !== null && !(Array.isArray(value) && value.length === 0));
  if (used.length === 0) return "has no value";
  const fixedDefault = column.default !== undefined && !is(column.default, SQL);
  if (fixedDefault && used.every((value) => value === column.default)) return "only has its default";
  const seen = new Set(used.flat());
  const unseen = (column.enumValues ?? []).filter((value) => !seen.has(value));
  return unseen.length > 0 ? `never is ${unseen.join(", ")}` : null;
}

describe("test data covers the schema", () => {
  // AGENTS.md §14: a feature that adds a table or a column adds test data for it.
  it.each(tables.map((table) => [getTableName(table), table] as const))("%s", async (name, table) => {
    const rows = (await test.db.select().from(table)) as Record<string, unknown>[];
    const gaps = Object.entries(getTableColumns(table)).filter(inUse).flatMap(([key, column]) => {
      const gap = DEFAULT_ONLY_COLUMNS.has(`${name}.${column.name}`) ? null : gapIn(column as PgColumn, rows.map((row) => row[key]));
      return gap ? [`${column.name} ${gap}`] : [];
    });
    expect(gaps, `Add test data in lib/db/seeds for ${name}`).toEqual([]);
  });
});

describe("test data makes sense", () => {
  it("never sells more spots than an event has", async () => {
    const events = await test.db.select().from(schema.events);
    const live = (await test.db.select().from(schema.bookings)).filter((booking) => isLiveBooking(booking, NOW));
    for (const event of events) {
      const taken = live.filter((booking) => booking.eventId === event.id).reduce((sum, booking) => sum + booking.spots, 0);
      expect(taken, event.title).toBeLessThanOrEqual(event.capacity);
    }
  });

  // Some dates count from today and others fall on set weekdays, so each day of the week places them differently.
  it.each([0, 1, 2, 3, 4, 5, 6])("never has a pitch taken twice, or while it's closed, when seeded %i days later", async (days) => {
    const later = await createTestDb();
    try {
      await seedDatabase(later.db, new Date(NOW.getTime() + days * 24 * 60 * 60 * 1000));
      const placed = (await later.db.select().from(schema.events)).filter((event) => event.spaceId && !event.cancelledAt);
      for (const space of new Set(placed.map((event) => event.spaceId))) expect(findClashes(placed.filter((event) => event.spaceId === space), [])).toEqual([]);
      for (const closure of await later.db.select().from(schema.spaceClosures)) expect(findClashes([closureSlot(closure)], placed.filter((event) => event.spaceId === closure.spaceId))).toEqual([]);
    } finally {
      await later.close();
    }
  });

  it("charges what the spots cost, and only takes money for paid events", async () => {
    const [events, bookings, payments, direct] = await Promise.all([test.db.select().from(schema.events), test.db.select().from(schema.bookings), test.db.select().from(schema.payments), test.db.select().from(schema.directPayments)]);
    const eventById = new Map(events.map((event) => [event.id, event]));
    for (const booking of bookings) {
      const event = eventById.get(booking.eventId);
      const payment = payments.find((row) => row.bookingId === booking.id);
      expect(payment !== undefined, event?.title).toBe(event?.payment === "online" && event.priceSantim > 0);
      if (payment) expect(payment.amountSantim).toBe(event!.priceSantim * booking.spots);
      if (payment?.status === "paid") expect(booking.status).toBe("confirmed");
      for (const paid of direct.filter((row) => row.bookingId === booking.id)) {
        expect(event?.payment).toBe("direct");
        expect(paid.amountSantim).toBeLessThanOrEqual(event!.priceSantim * booking.spots);
      }
    }
  });

  it("stores pictures that are real PNG files", async () => {
    const files = await test.db.select().from(schema.storedPictureFiles);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(detectPictureType(file.data)).toBe("image/png");
  });

  it("shows open events in search, and hides private, link-only, held, members-only, banned and cancelled ones", async () => {
    const found = new Set<string>();
    let after: EventCursor | null = null;
    do {
      const batch: EventBatch<EventRow> = await searchEvents(test.db, { query: "", after, now: NOW });
      batch.items.forEach((event) => found.add(event.id));
      after = batch.next;
    } while (after);
    expect(found).toContain(eventId("parkYoga"));
    for (const hidden of ["arenaLeague", "arenaTraining", "heldConference", "membersGame", "bannedRace", "bannedHostLeft", "cancelledConcert"] as const) expect(found, hidden).not.toContain(eventId(hidden));
  });
});

describe("seedDatabase, run again", () => {
  it("restores seeded rows, moves dates along and keeps rows people made", async () => {
    const own = await createTestDb();
    try {
      await seedDatabase(own.db, NOW);
      await own.db.insert(schema.users).values(person("dev", "A developer"));
      const [mine] = await own.db
        .insert(schema.events)
        .values({ title: "My own event", kind: "Meetup", venue: "Home", area: "Bole", latitude: 9, longitude: 38.7, startsAt: NOW, durationMinutes: 60, priceSantim: 0, capacity: 5, organizerId: "dev" })
        .returning();
      // Trying out a seeded event: a paid booking on it must not stop the next run.
      const [booking] = await own.db.insert(schema.bookings).values({ eventId: eventId("danceWorkshop"), userId: "dev", spots: 1, status: "confirmed" }).returning();
      await own.db.insert(schema.payments).values({ txRef: "meda-dev", bookingId: booking.id, eventId: eventId("danceWorkshop"), userId: "dev", amountSantim: 40_000, spots: 1, status: "paid" });
      await own.db.update(schema.events).set({ title: "Changed" }).where(inArray(schema.events.id, [eventId("parkYoga")]));
      // An event added in a seeded partner's workspace goes with that partner.
      const [added] = await own.db.insert(schema.events).values({ title: "Added to the arena", payment: "direct", kind: "5-a-side", venue: "Arena", area: "Bole", latitude: 9, longitude: 38.7, startsAt: NOW, durationMinutes: 60, priceSantim: 10_000, capacity: 5, organizationId: partnerId("arena") }).returning();
      await own.db.insert(schema.directPayments).values({ eventId: added.id, amountSantim: 10_000, method: "cash" });
      const count = (await own.db.select().from(schema.events)).length;

      await seedDatabase(own.db, new Date("2027-02-15T09:00:00Z"));

      const events = await own.db.select().from(schema.events);
      expect(events).toHaveLength(count - 1);
      expect(events.some((event) => event.title === "Added to the arena")).toBe(false);
      expect(events.find((event) => event.id === mine.id)?.title).toBe("My own event");
      const yoga = events.find((event) => event.id === eventId("parkYoga"));
      expect(yoga?.title).toBe("Morning yoga in the park");
      expect(yoga?.startsAt.toISOString()).toBe("2027-02-18T05:00:00.000Z");
      expect((await own.db.select().from(schema.payments)).some((payment) => payment.txRef === "meda-dev")).toBe(false);
    } finally {
      await own.close();
    }
  }, 20_000); // two full seeds, each hashing a password per person
});

describe("assertLocalDatabase", () => {
  it.each(["postgresql://meda:meda@localhost:5432/meda_app", "postgresql://meda:meda@127.0.0.1/meda_app", "postgresql://meda:meda@[::1]:5432/meda_app", "postgresql://meda:meda@postgres:5432/meda_app"])("allows %s", (url) => {
    expect(() => assertLocalDatabase(url)).not.toThrow();
  });

  it.each(["postgresql://u:p@db.example.com/meda_app", "postgresql://u:p@localhost.example.com/meda_app"])("refuses %s without repeating the password", (url) => {
    expect(() => assertLocalDatabase(url)).toThrow(/only goes into a local database/);
    expect(() => assertLocalDatabase(url)).not.toThrow(/u:p/);
  });
});
