// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, hostPayouts, payments } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn() } }));

const SECRET = "c".repeat(40);
const { GET } = await import("@/app/api/cron/decide-payouts/route");
const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/decide-payouts", { headers: authorization ? { authorization } : {} }));

beforeAll(async () => {
  vi.stubEnv("CRON_SECRET", SECRET);
  ({ db, close } = await createTestDb());
  await addPeople(db, "guest", "host");
  const [{ id: eventId }] = await db
    .insert(events)
    .values({ title: "Sunday run club", kind: "Run club", venue: "Meskel Square", area: "Kirkos", latitude: 9.01, longitude: 38.76, startsAt: new Date("2026-01-04T04:00:00Z"), durationMinutes: 90, priceSantim: 10000, capacity: 10, organizerId: "host" })
    .returning({ id: events.id });
  const [booking] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "confirmed", checkedInAt: new Date("2026-01-04T04:05:00Z") }).returning({ id: bookings.id });
  await db.insert(payments).values({ txRef: "meda-1", bookingId: booking.id, eventId, amountSantim: 10000, spots: 1, status: "paid", medaFeeSantim: 500 });
});

afterAll(async () => {
  vi.unstubAllEnvs();
  await close();
});

describe("GET /api/cron/decide-payouts", () => {
  it("is 401 without the scheduler's secret, and decides nothing", async () => {
    expect((await call()).status).toBe(401);
    expect((await call("Bearer wrong")).status).toBe(401);
    expect(await db.select().from(hostPayouts)).toEqual([]);
  });

  it("makes the payout of a finished event due and says how many", async () => {
    const response = await call(`Bearer ${SECRET}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ due: 1, review: 0, cancelled: 0 });
    expect(await db.select({ status: hostPayouts.status, amountSantim: hostPayouts.amountSantim }).from(hostPayouts)).toEqual([{ status: "due", amountSantim: 9500 }]);
  });
});
