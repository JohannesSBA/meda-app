// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, groupMembers, groups, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { loadDashboard } = await import("@/lib/dashboard/service");

const NOW = new Date("2026-12-18T09:00:00Z");
const ME = "me";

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
    organizerId: "host",
    ...overrides,
  };
}

describe("loadDashboard", () => {
  beforeAll(async () => {
    ({ db, close } = await createTestDb({ openPublicSide: true }));
    await addPeople(db, "me");
  });

  beforeEach(async () => {
    await db.delete(groupMembers);
    await db.delete(groups);
    await db.delete(bookings);
    await db.delete(events);
  });

  afterAll(async () => {
    await close();
  });

  it("is empty for a brand-new account", async () => {
    expect(await loadDashboard({ userId: ME, now: NOW, canBrowse: true })).toEqual({ nextUp: [], soon: [], groups: [], moreGroups: false });
    expect((await loadDashboard({ userId: ME, now: NOW, canBrowse: false })).soon).toBeNull();
  });

  it("shows my next events, events I could book and my groups", async () => {
    await db.insert(events).values(sampleEvent({ title: "I host", organizerId: ME }));
    const [booked] = await db.insert(events).values(sampleEvent({ title: "I booked" })).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: booked.id, userId: ME, spots: 2, status: "confirmed" });
    await db.insert(events).values(sampleEvent({ title: "Open to me" }));
    for (const name of ["One", "Two", "Three", "Four"]) {
      const [group] = await db.insert(groups).values({ name, kind: "pickup", area: "Bole", createdBy: ME }).returning({ id: groups.id });
      await db.insert(groupMembers).values({ groupId: group.id, userId: ME, role: "organizer" });
    }

    const view = await loadDashboard({ userId: ME, now: NOW, canBrowse: true });
    expect(view.nextUp.map((item) => item.event.title).sort()).toEqual(["I booked", "I host"]);
    expect(view.soon?.map((row) => row.event.title)).toEqual(["Open to me"]);
    expect(view.groups).toHaveLength(3);
    expect(view.moreGroups).toBe(true);
  });
});
