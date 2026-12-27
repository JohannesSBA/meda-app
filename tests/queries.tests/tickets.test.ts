// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, users, type NewEventRow } from "@/lib/db/schema";
import { addPeople, person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";
import { findForCheckIn, getTicket, listGuests, markCheckedIn } from "@/lib/tickets/queries";

const game: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  capacity: 10,
  organizerId: "host",
};
const first = new Date("2026-12-19T12:55:00Z");

describe("ticket queries", () => {
  let db: Database;
  let close: () => Promise<void>;
  let eventId: string;
  let ids: Record<string, string>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(users);
    await addPeople(db, "abebe", "tirunesh", "pending", "selam");
    [{ id: eventId }] = await db.insert(events).values(game).returning({ id: events.id });
    const rows = await db
      .insert(bookings)
      .values([
        { eventId, userId: "abebe", spots: 2, status: "confirmed" },
        { eventId, userId: "tirunesh", spots: 1, status: "confirmed" },
        { eventId, userId: "pending", spots: 1, status: "pending" },
        { eventId, userId: "selam", spots: 3, status: "confirmed" },
      ])
      .returning({ id: bookings.id, userId: bookings.userId });
    ids = Object.fromEntries(rows.map((row) => [row.userId, row.id]));
    await addPeople(db,
      person("abebe", "Abebe Bikila"),
      person("selam", "Selam"),
      person("tirunesh", "Tirunesh Dibaba"));
  });
  afterAll(async () => {
    await close();
  });

  it("gives a person their own confirmed booking as a ticket, and nobody else's", async () => {
    expect(await getTicket(db, { bookingId: ids.abebe, userId: "abebe" })).toMatchObject({
      spots: 2,
      checkedInAt: null,
      event: { id: eventId, title: "Saturday 5-a-side", venue: "Bole community pitch" },
    });
    expect(await getTicket(db, { bookingId: ids.abebe, userId: "tirunesh" })).toBeNull();
    expect(await getTicket(db, { bookingId: ids.pending, userId: "pending" })).toBeNull();
    expect(await getTicket(db, { bookingId: "nope", userId: "abebe" })).toBeNull();
  });

  it("lists confirmed guests by name, and checks in once", async () => {
    expect(await markCheckedIn(db, { bookingId: ids.tirunesh, arrivalId: randomUUID(), at: first, now: first })).toBe(true);
    expect(await markCheckedIn(db, { bookingId: ids.tirunesh, arrivalId: randomUUID(), at: new Date("2026-12-19T13:30:00Z"), now: new Date("2026-12-19T13:30:00Z") })).toBe(false);

    expect(await listGuests(db, eventId)).toEqual([
      { bookingId: ids.abebe, name: "Abebe Bikila", spots: 2, checkedInAt: null },
      { bookingId: ids.selam, name: "Selam", spots: 3, checkedInAt: null },
      { bookingId: ids.tirunesh, name: "Tirunesh Dibaba", spots: 1, checkedInAt: first },
    ]);
    expect(await findForCheckIn(db, ids.tirunesh)).toMatchObject({ eventId, status: "confirmed", checkedInAt: first, name: "Tirunesh Dibaba" });
    expect(await findForCheckIn(db, "nope")).toBeNull();
  });
});
