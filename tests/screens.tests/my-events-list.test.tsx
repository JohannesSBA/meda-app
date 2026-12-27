import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { bookings, events, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";

// A real (in-memory) database with every migration applied, and a signed-in person.
let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
let brokenDb = false;
vi.mock("@/lib/db/client", () => ({
  getDb: () => (brokenDb ? { select: () => { throw new Error("database down"); } } : db),
}));
const report = vi.hoisted(() => vi.fn<(error: unknown, context: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { withErrorReporting: createWithErrorReporting(report as never) };
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
const redirect = vi.fn(() => {
  throw new Error("redirected");
});
vi.mock("next/navigation", () => ({ redirect, unstable_rethrow: () => {} }));

const { MyEventsList } = await import("@/app/(app)/my-events/_components/my-events-list");

const ME = "user-me";

function sampleEvent(overrides: Partial<NewEventRow> = {}): NewEventRow {
  return {
    title: "Saturday 5-a-side",
    kind: "Pickup game",
    venue: "Bole community pitch",
    area: "Bole",
    latitude: 8.9935,
    longitude: 38.7861,
    // Far from the real clock the list reads, on either side.
    startsAt: new Date("2099-12-19T13:00:00Z"),
    durationMinutes: 90,
    priceSantim: 15000,
    capacity: 10,
    organizerId: "someone-else",
    ...overrides,
  };
}

async function renderList(params: Record<string, string> = {}) {
  render(await MyEventsList({ searchParams: Promise.resolve(params) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await addPeople(db, "user-me");
});

beforeEach(async () => {
  brokenDb = false;
  report.mockClear();
  await db.delete(bookings);
  await db.delete(events);
  signedInUser.mockResolvedValue({ id: ME, name: "Abebe Bikila", email: "abebe@example.com" });
});

afterAll(async () => {
  await close();
});

describe("MyEventsList", () => {
  it("shows hosted and booked events under coming up and finished", async () => {
    await db.insert(events).values(sampleEvent({ title: "Bole 5-a-side", organizerId: ME }));
    const [booked] = await db
      .insert(events)
      .values(sampleEvent({ title: "Kazanchis futsal", startsAt: new Date("2099-12-20T13:00:00Z") }))
      .returning({ id: events.id });
    await db.insert(bookings).values({ eventId: booked.id, userId: ME, spots: 2, status: "pending" });
    await db.insert(events).values(sampleEvent({ title: "Last season", organizerId: ME, startsAt: new Date("2020-01-04T13:00:00Z") }));

    await renderList();

    const upcoming = within(screen.getByRole("region", { name: "Coming up" })).getAllByRole("listitem");
    expect(upcoming.map((item) => item.textContent)).toEqual([
      expect.stringContaining("Bole 5-a-side"),
      expect.stringContaining("Kazanchis futsal"),
    ]);
    expect(upcoming[0]).toHaveTextContent("You're hosting");
    expect(upcoming[1]).toHaveTextContent("Booked 2 spots · waiting for payment");
    // Hosts go straight to managing their event; guests to the event page.
    expect(within(upcoming[0]).getByRole("link")).toHaveAttribute("href", expect.stringMatching(/^\/events\/[0-9a-f-]{36}\/manage$/));
    expect(within(upcoming[1]).getByRole("link")).toHaveAttribute("href", expect.stringMatching(/^\/events\/[0-9a-f-]{36}$/));

    const finished = within(screen.getByRole("region", { name: "Finished" })).getAllByRole("listitem");
    expect(finished).toHaveLength(1);
    expect(finished[0]).toHaveTextContent("Last season");
  });

  it("points to event search when there is nothing yet", async () => {
    await renderList();
    expect(screen.getByRole("heading", { name: "No events yet" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Find an event" })).toHaveAttribute("href", "/events");
  });

  it("links to the next page", async () => {
    await db.insert(events).values(Array.from({ length: 21 }, () => sampleEvent({ organizerId: ME })));
    await renderList();
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/my-events?page=2");
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(renderList()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith("/auth/sign-in");
  });

  it("says a page past the end is empty and links to the first page", async () => {
    await db.insert(events).values(sampleEvent({ organizerId: ME }));
    await renderList({ page: "4" });
    expect(screen.getByRole("heading", { name: "Nothing on page 4" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the first page" })).toHaveAttribute("href", "/my-events");
  });

  it("reports a failed load with whose list it was, then rethrows", async () => {
    brokenDb = true;
    await expect(renderList({ page: "2" })).rejects.toThrow("database down");
    expect(report).toHaveBeenCalledWith(expect.any(Error), {
      operation: "my_events.list",
      userId: ME,
      details: { page: 2 },
    });
  });
});
