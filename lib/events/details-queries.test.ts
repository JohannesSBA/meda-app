// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, userProfiles, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { getEventDetails } from "@/lib/events/queries";

const game: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
  organizerId: "host",
};

const now = new Date("2026-12-18T10:00:00Z");

describe("getEventDetails", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });

  beforeEach(async () => {
    await db.delete(events);
    await db.delete(userProfiles);
  });

  afterAll(async () => {
    await close();
  });

  it("returns the event, the host's name and the spots held by live bookings (not cancelled or expired holds)", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila" });
    await db.insert(bookings).values([
      { eventId: id, userId: "a", spots: 2, status: "confirmed" },
      { eventId: id, userId: "b", spots: 3, status: "pending" },
      { eventId: id, userId: "c", spots: 4, status: "cancelled" },
      { eventId: id, userId: "d", spots: 1, status: "pending", holdExpiresAt: new Date(now.getTime() - 1000) },
    ]);

    const details = await getEventDetails(db, id, now);

    expect(details?.event.title).toBe("Saturday 5-a-side");
    expect(details?.hostName).toBe("Abebe Bikila");
    expect(details?.spotsTaken).toBe(5);
  });

  it("has no host name when Meda doesn't know the host, and 0 spots taken without bookings", async () => {
    const [{ id }] = await db.insert(events).values({ ...game, organizerId: null }).returning({ id: events.id });

    expect(await getEventDetails(db, id, now)).toMatchObject({ hostName: null, spotsTaken: 0 });
  });

  it("returns null for an unknown or malformed id", async () => {
    expect(await getEventDetails(db, "00000000-0000-4000-8000-000000000000", now)).toBeNull();
    expect(await getEventDetails(db, "not-an-id", now)).toBeNull();
  });
});
