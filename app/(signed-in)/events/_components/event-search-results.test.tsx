import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { Db } from "@/lib/db/types";

// The results read a real (in-memory) database with every migration applied.
let db: Db;
let close: () => Promise<void>;
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));

const { EventSearchResults } = await import("@/app/(signed-in)/events/_components/event-search-results");

function sampleEvent(overrides: Partial<NewEventRow> = {}): NewEventRow {
  return {
    title: "Saturday 5-a-side",
    kind: "Pickup game",
    venue: "Bole community pitch",
    area: "Bole",
    latitude: 8.9935,
    longitude: 38.7861,
    // Far enough ahead that the real clock the page reads never passes it.
    startsAt: new Date("2099-12-19T13:00:00Z"),
    durationMinutes: 90,
    priceSantim: 15000,
    capacity: 10,
    ...overrides,
  };
}

async function renderResults(params: Record<string, string>) {
  render(await EventSearchResults({ searchParams: Promise.resolve(params) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

beforeEach(async () => {
  await db.delete(events);
});

afterAll(async () => {
  await close();
});

describe("EventSearchResults", () => {
  it("names the search and lists matching events with time, place and price", async () => {
    await db.insert(events).values([sampleEvent(), sampleEvent({ title: "Kazanchis futsal", venue: "Kazanchis hall", area: "Kirkos" })]);
    await renderResults({ q: "  bole " });

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Events matching “bole”");
    const list = screen.getByRole("region", { name: "Events" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Saturday 5-a-side");
    expect(items[0]).toHaveTextContent("Sat, Dec 19");
    expect(items[0]).toHaveTextContent("Pickup game · Bole community pitch, Bole");
    expect(items[0]).toHaveTextContent("150 ETB");
  });

  it("explains an empty result and links back to every event", async () => {
    await db.insert(events).values(sampleEvent());
    await renderResults({ q: "volleyball" });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("No upcoming events match “volleyball”");
    expect(screen.getByRole("link", { name: "See all upcoming events" })).toHaveAttribute("href", "/events");
  });

  it("lists every upcoming event when nothing was typed", async () => {
    await db.insert(events).values([sampleEvent(), sampleEvent({ title: "Kazanchis futsal" })]);
    await renderResults({});

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Upcoming events");
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("keeps the query in the page links", async () => {
    await db.insert(events).values(Array.from({ length: 21 }, () => sampleEvent()));
    await renderResults({ q: "bole" });

    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/events?q=bole&page=2");
  });
});
