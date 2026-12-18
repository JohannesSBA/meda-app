// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, groupMembers, notifications, userProfiles } from "@/lib/db/schema";
import { createGroup } from "@/lib/groups/queries";
import { createTestDb } from "@/lib/db/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { hostEvent, loadEventDetails } = await import("@/lib/events/service");

const input = {
  title: "Friday night 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2099-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
};

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

describe("hostEvent", () => {
  it("stores the event with its host and remembers the host's name", async () => {
    const result = await hostEvent({ host: { id: "host-1", name: "Abebe Bikila" }, input, now: new Date("2026-12-18T09:00:00Z") });
    if (!result.ok) throw new Error("expected the event to be stored");

    const details = await loadEventDetails(result.eventId);
    expect(details).toMatchObject({ hostName: "Abebe Bikila", spotsTaken: 0, event: { ...input, organizerId: "host-1" } });
  });

  it("keeps nothing when the insert fails", async () => {
    await expect(
      hostEvent({ host: { id: "host-2", name: "Tirunesh" }, input: { ...input, capacity: 0 }, now: new Date() }),
    ).rejects.toThrow();
    expect(await db.select().from(userProfiles).where(eq(userProfiles.userId, "host-2"))).toHaveLength(0);
    expect(await db.select().from(events)).toHaveLength(1);
  });

  it("schedules a group game for organizers only, and tells the other members", async () => {
    const groupId = await createGroup(db, { userId: "org", input: { name: "Bole Lions", kind: "team", area: "Bole" } });
    await db.insert(groupMembers).values([
      { groupId, userId: "member-1" },
      { groupId, userId: "member-2" },
    ]);
    const now = new Date("2026-12-18T09:00:00Z");

    expect(await hostEvent({ host: { id: "member-1", name: "Member" }, input, now, group: { id: groupId, membersOnly: true } })).toEqual({
      ok: false,
      reason: "not-organizer",
    });

    const result = await hostEvent({ host: { id: "org", name: "Organizer" }, input, now, group: { id: groupId, membersOnly: true } });
    if (!result.ok) throw new Error("expected the game to be stored");
    const [game] = await db.select().from(events).where(eq(events.id, result.eventId));
    expect(game).toMatchObject({ groupId, membersOnly: true });
    const told = await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications).where(eq(notifications.eventId, result.eventId));
    expect(told.sort((a, b) => a.userId.localeCompare(b.userId))).toEqual([
      { userId: "member-1", kind: "group_game" },
      { userId: "member-2", kind: "group_game" },
    ]);
    expect((await loadEventDetails(result.eventId))?.groupName).toBe("Bole Lions");
  });
});
