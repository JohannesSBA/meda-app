// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";

let db: Database;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { GET } = await import("@/app/api/events/in-area/route");

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await db.insert(events).values({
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
  });
});

afterAll(async () => {
  await close();
});

describe("GET /api/events/in-area", () => {
  it("returns pins inside the box as plain JSON with a link to each event", async () => {
    const response = await GET(new Request("http://localhost/api/events/in-area?bbox=8.9,38.6,9.1,38.9"));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.truncated).toBe(false);
    expect(body.events).toEqual([
      expect.objectContaining({
        title: "Friday 5-a-side",
        startsAt: "2099-01-09T15:00:00.000Z",
        spotsLeft: 10,
        href: expect.stringMatching(/^\/events\/[0-9a-f-]{36}$/),
      }),
    ]);
  });

  it("is empty outside the box and 400 for a bad one", async () => {
    const empty = await GET(new Request("http://localhost/api/events/in-area?bbox=7,38,7.2,38.2"));
    expect((await empty.json()).events).toEqual([]);
    const bad = await GET(new Request("http://localhost/api/events/in-area?bbox=nope"));
    expect(bad.status).toBe(400);
  });

  it("applies the filters in the URL", async () => {
    const free = await GET(new Request("http://localhost/api/events/in-area?bbox=8.9,38.6,9.1,38.9&price=free"));
    expect((await free.json()).events).toEqual([]);
    const football = await GET(new Request("http://localhost/api/events/in-area?bbox=8.9,38.6,9.1,38.9&kind=5-a-side&price=200"));
    expect((await football.json()).events).toHaveLength(1);
  });
});
