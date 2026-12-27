// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, featureFlags, notifications, organizationMembers, organizations, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { canOpenEvent } from "@/lib/events/rules";
import { asShownNow } from "@/lib/events/shown-now";
import { EVENT_VISIBILITIES } from "@/lib/events/visibility";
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
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await addPeople(db, "staff", "user-me", "booked", "user-someone", "holding", "lapsed", "left", "stranger");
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
    const older = (await notify(db, { userId: ME, kind: "event_changed", eventId })) as string;
    await db.update(notifications).set({ createdAt: new Date("2026-12-01T09:00:00Z") }).where(eq(notifications.id, older));
    await notify(db, { userId: SOMEONE, kind: "event_cancelled", eventId });

    const page = await listNotifications(db, { userId: ME, page: 1, now: NOW });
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
    const first = await listNotifications(db, { userId: ME, page: 1, now: NOW });
    const second = await listNotifications(db, { userId: ME, page: 2, now: NOW });
    expect(first.items).toHaveLength(PAGE_SIZE);
    expect(first.hasNextPage).toBe(true);
    expect(second.items).toHaveLength(1);
  });

  it("counts only unread ones, and marking some read changes only those", async () => {
    const a = (await notify(db, { userId: ME, kind: "booking_confirmed", eventId })) as string;
    await notify(db, { userId: ME, kind: "payment_received", eventId });
    const theirs = (await notify(db, { userId: SOMEONE, kind: "event_changed", eventId })) as string;
    expect(await countUnread(db, { userId: ME, now: NOW })).toBe(2);

    // Someone else's id and junk are ignored.
    expect(await markRead(db, { userId: ME, ids: [a, theirs, "not-a-uuid"], now: NOW })).toBe(1);
    expect(await countUnread(db, { userId: ME, now: NOW })).toBe(1);
    expect(await countUnread(db, { userId: SOMEONE, now: NOW })).toBe(1);

    const [read] = (await listNotifications(db, { userId: ME, page: 1, now: NOW })).items.filter((item) => item.id === a);
    expect(read.readAt).toEqual(NOW);
  });

  it("marks every unread one read, and never moves an earlier read time", async () => {
    const earlier = new Date("2026-12-17T09:00:00Z");
    const a = (await notify(db, { userId: ME, kind: "booking_confirmed", eventId })) as string;
    await markRead(db, { userId: ME, ids: [a], now: earlier });
    await notify(db, { userId: ME, kind: "event_changed", eventId });

    expect(await markRead(db, { userId: ME, now: NOW })).toBe(1);
    expect(await countUnread(db, { userId: ME, now: NOW })).toBe(0);
    const items = (await listNotifications(db, { userId: ME, page: 1, now: NOW })).items;
    expect(items.find((item) => item.id === a)?.readAt).toEqual(earlier);
  });

  it("does nothing for an empty or junk-only list of ids", async () => {
    await notify(db, { userId: ME, kind: "booking_confirmed", eventId });
    expect(await markRead(db, { userId: ME, ids: [], now: NOW })).toBe(0);
    expect(await markRead(db, { userId: ME, ids: ["junk"], now: NOW })).toBe(0);
    expect(await countUnread(db, { userId: ME, now: NOW })).toBe(1);
  });

  it("goes with its event", async () => {
    await notify(db, { userId: ME, kind: "event_cancelled", eventId });
    await db.delete(events);
    expect(await countUnread(db, { userId: ME, now: NOW })).toBe(0);
  });

  it("leaves out events the person can't open, by the same rule as the event page", async () => {
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Arena", dealAmountSantim: 500000, dealPeriod: "month" }).returning({ id: organizations.id });
    await db.insert(organizationMembers).values({ userId: "staff", organizationId, role: "manager" });
    await addPeople(db, { id: "admin", name: "Admin", email: "admin@example.com", role: "admin", twoFactorEnabled: true });
    await db.insert(bookings).values([
      { eventId, userId: "booked", spots: 1, status: "confirmed" },
      { eventId, userId: "holding", spots: 1, status: "pending", holdExpiresAt: new Date(NOW.getTime() + 60_000) },
      { eventId, userId: "lapsed", spots: 1, status: "pending", holdExpiresAt: NOW },
      { eventId, userId: "left", spots: 1, status: "cancelled" },
    ]);
    const outsider = { runsIt: false, isAdmin: false, booking: null };
    const viewers = {
      staff: { ...outsider, runsIt: true },
      admin: { ...outsider, isAdmin: true },
      booked: { ...outsider, booking: "live" as const },
      holding: { ...outsider, booking: "live" as const },
      lapsed: { ...outsider, booking: "ended" as const },
      left: { ...outsider, booking: "ended" as const },
      stranger: outsider,
    };
    for (const userId of Object.keys(viewers)) await notify(db, { userId, kind: "event_changed", eventId });

    const setPublicSide = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "public_marketplace"));
    for (const isOpen of [false, true]) {
      await setPublicSide(isOpen);
      for (const visibility of EVENT_VISIBILITIES) {
        for (const cancelledAt of [null, NOW]) {
          await db.update(events).set({ organizationId, visibility, cancelledAt });
          const event = await asShownNow(db, { visibility, cancelledAt });
          for (const [userId, viewer] of Object.entries(viewers)) {
            const shown = canOpenEvent(event, viewer) ? 1 : 0;
            const label = `${userId}, ${visibility}, ${cancelledAt ? "cancelled" : "on"}, public side ${isOpen ? "on" : "off"}`;
            expect((await listNotifications(db, { userId, page: 1, now: NOW })).items, label).toHaveLength(shown);
            expect(await countUnread(db, { userId, now: NOW }), label).toBe(shown);
          }
        }
      }
    }

    // A regular host runs their own event, so they keep hearing about it.
    await setPublicSide(false);
    await db.update(events).set({ organizationId: null, organizerId: "stranger", visibility: "public", cancelledAt: null });
    expect(await countUnread(db, { userId: "stranger", now: NOW })).toBe(1);
    await setPublicSide(true);
  });

  it("skips someone who has no account any more", async () => {
    expect(await notify(db, { userId: "deleted-host", kind: "payment_received", eventId })).toBeNull();
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("refuses unknown kinds in the database", async () => {
    await expect(
      db.insert(notifications).values({ userId: ME, kind: "spam" as never, eventId }),
    ).rejects.toThrow();
  });

  it("needs a person", async () => {
    await expect(countUnread(db, { userId: "", now: NOW })).rejects.toThrow("signed-in person's id");
  });
});
