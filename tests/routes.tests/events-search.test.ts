// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, organizations, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import type { EventCardBatch } from "@/lib/events/cards";
import { formatEventCursor } from "@/lib/events/cursor";

let db: Database;
let close: () => Promise<void>;
vi.mock("next/cache", () => ({ io: async () => {} }));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const search = (await import("@/app/api/events/search/route")).GET;
const hosted = (await import("@/app/api/people/[userId]/events/route")).GET;

const game = (values: Partial<NewEventRow>): NewEventRow => ({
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
  ...values,
});
const START = formatEventCursor({ startsAt: new Date("2099-01-01T00:00:00Z"), id: "00000000-0000-0000-0000-000000000000" });
const titles = async (response: Response) => ((await response.json()) as EventCardBatch).events.map((event) => event.title);

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await addPeople(db, person("host", "Abebe Bikila"));
  const [partner] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 100_000, dealPeriod: "month" }).returning();
  await db.insert(events).values([
    game({ title: "Before the cursor", startsAt: new Date("2098-12-01T00:00:00Z") }),
    game({}),
    game({ title: "Free run", kind: "Group run", priceSantim: 0 }),
    game({ title: "Someone else's", organizerId: "other" }),
    game({ title: "Private league", organizationId: partner.id, visibility: "private" }),
    game({ title: "Long ago", startsAt: new Date("2020-01-01T00:00:00Z") }),
  ]);
});
afterAll(() => close());

describe("GET /api/events/search", () => {
  const get = (params: Record<string, string>) => search(new Request(`http://localhost/api/events/search?${new URLSearchParams(params)}`));

  it("answers the cards after the cursor, narrowed like the page", async () => {
    expect((await titles(await get({ after: START }))).sort()).toEqual(["Free run", "Friday 5-a-side", "Someone else's"]);
    expect(await titles(await get({ after: START, q: "friday" }))).toEqual(["Friday 5-a-side"]);
    expect(await titles(await get({ after: START, price: "free" }))).toEqual(["Free run"]);
  });

  it("refuses a missing or malformed cursor instead of starting over", async () => {
    expect((await get({})).status).toBe(400);
    expect((await get({ after: "2" })).status).toBe(400);
  });
});

describe("GET /api/people/[userId]/events", () => {
  const get = (userId: string, params: Record<string, string>) =>
    hosted(new Request(`http://localhost/api/people/x/events?${new URLSearchParams(params)}`), { params: Promise.resolve({ userId }) });

  it("answers only that host's public events, upcoming or past", async () => {
    expect((await titles(await get("host", { after: START }))).sort()).toEqual(["Free run", "Friday 5-a-side"]);
    expect(await titles(await get("host", { after: START, view: "past" }))).toEqual(["Long ago"]);
    expect(await titles(await get("nobody", { after: START }))).toEqual([]);
  });

  it("refuses a malformed id or cursor", async () => {
    expect((await get("a b", { after: START })).status).toBe(400);
    expect((await get("host", {})).status).toBe(400);
  });
});
