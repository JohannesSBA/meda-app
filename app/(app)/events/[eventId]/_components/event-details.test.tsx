import { render, screen } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, userProfiles, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";

// A real (in-memory) database with every migration applied, and whoever is signed in.
let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const { EventDetails } = await import("@/app/(app)/events/[eventId]/_components/event-details");

const game: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  // Far in the future, so the real clock the page reads never makes it finished.
  startsAt: new Date("2099-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
  organizerId: "host",
};

async function show(eventId: string) {
  render(await EventDetails({ params: Promise.resolve({ eventId }) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

beforeEach(async () => {
  await db.delete(events);
  await db.delete(userProfiles);
  signedInUser.mockResolvedValue(null);
});

afterAll(async () => {
  await close();
});

describe("EventDetails", () => {
  it("shows what, when, where, price, spots left and the host", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await db.insert(userProfiles).values({ userId: "host", name: "Abebe Bikila" });
    await db.insert(bookings).values({ eventId: id, userId: "a", spots: 3, status: "confirmed" });

    await show(id);

    expect(screen.getByRole("heading", { level: 1, name: "Saturday 5-a-side" })).toBeInTheDocument();
    expect(screen.getByText("Sat, Dec 19, 4:00 – 5:30 PM EAT")).toBeInTheDocument();
    expect(screen.getByText("Bole community pitch")).toBeInTheDocument();
    expect(screen.getByText("150 ETB a spot")).toBeInTheDocument();
    expect(screen.getByText("7 of 10 left")).toBeInTheDocument();
    expect(screen.getByText("Abebe Bikila")).toBeInTheDocument();
    expect(screen.getByTitle("Map of Bole community pitch")).toHaveAttribute("loading", "lazy");
    expect(screen.getByRole("link", { name: "Directions" })).toHaveAttribute("href", expect.stringContaining("google.com/maps"));
  });

  it("asks signed-out visitors to sign in to book", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await show(id);
    expect(screen.getByRole("link", { name: "Sign in to book" })).toHaveAttribute("href", "/auth/sign-in");
  });

  it("tells the host they're hosting instead of offering to book", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    signedInUser.mockResolvedValue({ id: "host", name: "Abebe", email: "a@example.com" });
    await show(id);
    expect(screen.getByText("You're hosting this event.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in to book" })).not.toBeInTheDocument();
  });

  it("says when the event is full or finished", async () => {
    const [{ id: fullId }] = await db.insert(events).values({ ...game, capacity: 2 }).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: fullId, userId: "a", spots: 2, status: "pending" });
    await show(fullId);
    expect(screen.getByText("Full · all 2 taken")).toBeInTheDocument();
    expect(screen.getByText("This event is full.")).toBeInTheDocument();

    const [{ id: pastId }] = await db
      .insert(events)
      .values({ ...game, title: "Old game", startsAt: new Date("2020-01-01T10:00:00Z") })
      .returning({ id: events.id });
    await show(pastId);
    expect(screen.getByText("This event has finished.")).toBeInTheDocument();
  });

  it("is a 404 for an unknown or malformed id", async () => {
    await expect(show("00000000-0000-4000-8000-000000000000")).rejects.toThrow("NOT_FOUND");
    await expect(show("nope")).rejects.toThrow("NOT_FOUND");
  });
});
