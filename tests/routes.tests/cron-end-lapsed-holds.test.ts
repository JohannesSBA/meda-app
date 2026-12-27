// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, notifications } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn() } }));

const SECRET = "c".repeat(40);
const { GET } = await import("@/app/api/cron/end-lapsed-holds/route");
const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/end-lapsed-holds", { headers: authorization ? { authorization } : {} }));

beforeAll(async () => {
  vi.stubEnv("CRON_SECRET", SECRET);
  ({ db, close } = await createTestDb());
  await addPeople(db, "guest");
  const [{ id: eventId }] = await db
    .insert(events)
    .values({
      title: "Friday 5-a-side",
      kind: "5-a-side",
      venue: "Bole community pitch",
      area: "Bole",
      latitude: 8.9935,
      longitude: 38.7861,
      startsAt: new Date("2099-01-09T15:00:00Z"),
      durationMinutes: 90,
      priceSantim: 15000,
      capacity: 10,
      organizerId: "host",
    })
    .returning({ id: events.id });
  await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "pending", holdExpiresAt: new Date("2026-01-01T00:00:00Z") });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await close();
});

describe("GET /api/cron/end-lapsed-holds", () => {
  it("is 401 without the scheduler's secret, and changes nothing", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("ends lapsed holds and says how many", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ events: 1, holds: 1 });
    expect(await db.select({ kind: notifications.kind }).from(notifications)).toEqual([{ kind: "hold_expired" }]);
  });
});
