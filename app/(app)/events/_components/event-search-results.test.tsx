import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { Database } from "@/lib/db/client";

// The results read a real (in-memory) database with every migration applied.
let db: Database;
let close: () => Promise<void>;
let brokenDb = false;
vi.mock("@/lib/db/client", () => ({
  getDb: () => (brokenDb ? { select: () => { throw new Error("database down"); } } : db),
}));
const report = vi.hoisted(() => vi.fn<(error: unknown, context: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { withErrorReporting: createWithErrorReporting(report as never) };
});

const { EventSearchResults } = await import("@/app/(app)/events/_components/event-search-results");
const { parseEventFilters } = await import("@/lib/events/filters");
const { parseSearchQuery } = await import("@/lib/events/search");
const { parsePage } = await import("@/lib/pagination");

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
  // Read the URL the way the page does.
  render(await EventSearchResults({ query: parseSearchQuery(params.q), filters: parseEventFilters((name) => params[name]), page: parsePage(params.page) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

beforeEach(async () => {
  brokenDb = false;
  report.mockClear();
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

  it("says a page past the end is empty and links to the first page", async () => {
    await db.insert(events).values(sampleEvent());
    await renderResults({ q: "bole", page: "3" });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Nothing on page 3");
    expect(screen.getByRole("link", { name: "Back to the first page" })).toHaveAttribute("href", "/events?q=bole");
    expect(screen.queryByText("No upcoming events match “bole”")).not.toBeInTheDocument();
  });

  it("reports a failed search with what was searched, then rethrows", async () => {
    brokenDb = true;
    await expect(renderResults({ q: "bole", page: "2", kind: "running", price: "free" })).rejects.toThrow("database down");

    expect(report).toHaveBeenCalledWith(expect.any(Error), {
      operation: "events.search",
      details: { query: "bole", page: 2, filters: { kind: "running", price: "free" } },
    });
  });

  it("narrows by type, price and spots left, and keeps the filters in the page links", async () => {
    await db.insert(events).values([
      ...Array.from({ length: 21 }, () => sampleEvent({ title: "Entoto run", kind: "Group run", priceSantim: 0 })),
      sampleEvent({ title: "Paid run", kind: "Group run", priceSantim: 50000 }),
      sampleEvent({ title: "Free futsal", priceSantim: 0 }),
    ]);
    await renderResults({ kind: "running", price: "free" });

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(20);
    for (const item of items) expect(item).toHaveTextContent("Entoto run");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/events?kind=running&price=free&page=2");
  });

  it("says no event matches the filters and links to the same search without them", async () => {
    await db.insert(events).values(sampleEvent());
    await renderResults({ q: "bole", price: "free" });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("No upcoming events match these filters");
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/events?q=bole");
  });
});
