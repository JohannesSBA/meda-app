// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, userProfiles } from "@/lib/db/schema";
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
    const id = await hostEvent({ host: { id: "host-1", name: "Abebe Bikila" }, input, now: new Date("2026-12-18T09:00:00Z") });

    const details = await loadEventDetails(id);
    expect(details).toMatchObject({ hostName: "Abebe Bikila", spotsTaken: 0, event: { ...input, organizerId: "host-1" } });
  });

  it("keeps nothing when the insert fails", async () => {
    await expect(
      hostEvent({ host: { id: "host-2", name: "Tirunesh" }, input: { ...input, capacity: 0 }, now: new Date() }),
    ).rejects.toThrow();
    expect(await db.select().from(userProfiles).where(eq(userProfiles.userId, "host-2"))).toHaveLength(0);
    expect(await db.select().from(events)).toHaveLength(1);
  });
});
