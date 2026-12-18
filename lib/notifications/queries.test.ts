// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, notifications, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { countUnread, listNotifications, markRead, notify } from "@/lib/notifications/queries";
import { PAGE_SIZE } from "@/lib/pagination";

const ME = "user-me";
const SOMEONE = "user-someone";
const NOW = new Date("2026-12-18T09:00:00Z");

const sampleEvent: NewEventRow = {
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
};

let db: Database;
let close: () => Promise<void>;
let eventId: string;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

beforeEach(async () => {
  await db.delete(notifications);
  await db.delete(events);
  [{ id: eventId }] = await db.insert(events).values(sampleEvent).returning({ id: events.id });
});

afterAll(async () => {
  await close();
});

describe("notifications", () => {
  it("lists the person's own notifications newest first, with their event", async () => {
    await notify(db, { userId: ME, kind: "booking_confirmed", eventId });
    const older = await notify(db, { userId: ME, kind: "event_changed", eventId });
    await db.update(notifications).set({ createdAt: new Date("2026-12-01T09:00:00Z") }).where(eq(notifications.id, older));
    await notify(db, { userId: SOMEONE, kind: "event_cancelled", eventId });

    const page = await listNotifications(db, { userId: ME, page: 1 });
    expect(page.items.map((item) => item.kind)).toEqual(["booking_confirmed", "event_changed"]);
    expect(page.items[0].event).toMatchObject({ id: eventId, title: "Saturday 5-a-side", area: "Bole" });
    expect(page.items[0].readAt).toBeNull();
    expect(page.hasNextPage).toBe(false);
  });

  it("pages through them", async () => {
    await db.insert(notifications).values(
      Array.from({ length: PAGE_SIZE + 1 }, (_, index) => ({
        userId: ME,
        kind: "booking_confirmed" as const,
        eventId,
        createdAt: new Date(NOW.getTime() - index * 60_000),
      })),
    );
    const first = await listNotifications(db, { userId: ME, page: 1 });
    const second = await listNotifications(db, { userId: ME, page: 2 });
    expect(first.items).toHaveLength(PAGE_SIZE);
    expect(first.hasNextPage).toBe(true);
    expect(second.items).toHaveLength(1);
  });

  it("counts only unread ones, and marking some read changes only those", async () => {
    const a = await notify(db, { userId: ME, kind: "booking_confirmed", eventId });
    await notify(db, { userId: ME, kind: "payment_received", eventId });
    const theirs = await notify(db, { userId: SOMEONE, kind: "event_changed", eventId });
    expect(await countUnread(db, ME)).toBe(2);

    // Someone else's id and junk are ignored.
    expect(await markRead(db, { userId: ME, ids: [a, theirs, "not-a-uuid"], now: NOW })).toBe(1);
    expect(await countUnread(db, ME)).toBe(1);
    expect(await countUnread(db, SOMEONE)).toBe(1);

    const [read] = (await listNotifications(db, { userId: ME, page: 1 })).items.filter((item) => item.id === a);
    expect(read.readAt).toEqual(NOW);
  });

  it("marks every unread one read, and never moves an earlier read time", async () => {
    const earlier = new Date("2026-12-17T09:00:00Z");
    const a = await notify(db, { userId: ME, kind: "booking_confirmed", eventId });
    await markRead(db, { userId: ME, ids: [a], now: earlier });
    await notify(db, { userId: ME, kind: "event_changed", eventId });

    expect(await markRead(db, { userId: ME, now: NOW })).toBe(1);
    expect(await countUnread(db, ME)).toBe(0);
    const items = (await listNotifications(db, { userId: ME, page: 1 })).items;
    expect(items.find((item) => item.id === a)?.readAt).toEqual(earlier);
  });

  it("does nothing for an empty or junk-only list of ids", async () => {
    await notify(db, { userId: ME, kind: "booking_confirmed", eventId });
    expect(await markRead(db, { userId: ME, ids: [], now: NOW })).toBe(0);
    expect(await markRead(db, { userId: ME, ids: ["junk"], now: NOW })).toBe(0);
    expect(await countUnread(db, ME)).toBe(1);
  });

  it("goes with its event", async () => {
    await notify(db, { userId: ME, kind: "event_cancelled", eventId });
    await db.delete(events);
    expect(await countUnread(db, ME)).toBe(0);
  });

  it("refuses unknown kinds in the database", async () => {
    await expect(
      db.insert(notifications).values({ userId: ME, kind: "spam" as never, eventId }),
    ).rejects.toThrow();
  });

  it("needs a person", async () => {
    await expect(countUnread(db, "")).rejects.toThrow("signed-in person's id");
  });
});
