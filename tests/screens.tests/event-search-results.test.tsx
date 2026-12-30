import { cleanup, render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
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
const { parseEventCursor } = await import("@/lib/events/cursor");

const AT_THE_END = "2199-01-01T00:00:00.000Z_3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";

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
  render(await EventSearchResults({ query: parseSearchQuery(params.q), filters: parseEventFilters((name) => params[name]), after: parseEventCursor(params.after) }));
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
  it("lists matching events with time, place and price", async () => {
    await db.insert(events).values([sampleEvent(), sampleEvent({ title: "Kazanchis futsal", venue: "Kazanchis hall", area: "Kirkos" })]);
    await renderResults({ q: "  bole " });

    const list = screen.getByRole("region", { name: "Events" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Saturday 5-a-side");
    expect(items[0]).toHaveTextContent("Sat, Dec 19");
    expect(items[0]).toHaveTextContent("Bole community pitch, Bole");
    expect(items[0]).toHaveTextContent("150 ETB");
    expect(within(items[0]).getByRole("link")).toHaveAttribute("href", expect.stringMatching(/^\/events\/[0-9a-f-]{36}$/));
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

    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("says there are no more events after the last one, and links to the first", async () => {
    await db.insert(events).values(sampleEvent());
    await renderResults({ q: "bole", after: AT_THE_END });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("No more events");
    expect(screen.getByRole("link", { name: "Start from the first event" })).toHaveAttribute("href", "/events?q=bole");
    expect(screen.queryByText("No upcoming events match “bole”")).not.toBeInTheDocument();
  });

  it("reports a failed search with what was searched, then rethrows", async () => {
    brokenDb = true;
    await expect(renderResults({ q: "bole", after: AT_THE_END, kind: "running", price: "free" })).rejects.toThrow("database down");

    expect(report).toHaveBeenCalledWith(expect.any(Error), {
      operation: "events.search",
      details: { query: "bole", after: AT_THE_END, filters: { kind: "running", price: "free" } },
    });
  });

  it("narrows by type, price and spots left, and keeps the search and filters when more load", async () => {
    await db.insert(events).values([
      ...Array.from({ length: 25 }, () => sampleEvent({ title: "Entoto run", kind: "Group run", priceSantim: 0 })),
      sampleEvent({ title: "Paid run", kind: "Group run", priceSantim: 50000 }),
      sampleEvent({ title: "Free futsal", priceSantim: 0 }),
    ]);
    await renderResults({ q: "entoto", kind: "running", price: "free" });

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(24);
    for (const item of items) expect(item).toHaveTextContent("Entoto run");
    expect(screen.getByRole("link", { name: "Show more events" })).toHaveAttribute("href", expect.stringMatching(/^\/events\?q=entoto&kind=running&price=free&after=2099-/));
  });

  it("says no event matches the filters and links to the same search without them", async () => {
    await db.insert(events).values(sampleEvent());
    await renderResults({ q: "bole", price: "free" });

    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Nothing like that right now");
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/events?q=bole");
  });

  it("offers to look beyond the chosen city when a search finds nothing there", async () => {
    await renderResults({ q: "runners", city: "mekelle" });
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("No upcoming events match “runners”");
    expect(screen.getByRole("button", { name: "See all of Ethiopia" })).toBeInTheDocument();
    cleanup();

    // With filters on too, looking further keeps them.
    await renderResults({ q: "runners", kind: "running", city: "mekelle" });
    const wider = screen.getByRole("button", { name: "See all of Ethiopia" }).closest("form");
    const kept = new URLSearchParams(new FormData(wider!).get("search") as string);
    expect(kept.get("q")).toBe("runners");
    expect(kept.get("kind")).toBe("running");
    expect(screen.getByRole("link", { name: "Clear filters" })).toBeInTheDocument();
  });

  it("keeps to the chosen city, and offers the rest of Ethiopia when nothing is there", async () => {
    await db.insert(events).values(sampleEvent());
    await renderResults({ city: "addis-ababa" });
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    cleanup();

    await renderResults({ city: "mekelle" });
    expect(screen.getByRole("heading", { level: 2 })).toHaveTextContent("Nothing planned in Mekelle yet");
    expect(screen.getByRole("button", { name: "See all of Ethiopia" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Host an event" })).toHaveAttribute("href", "/events/new");
  });
});
