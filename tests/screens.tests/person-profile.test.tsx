import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, users, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";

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

const { generateMetadata } = await import("@/app/(app)/people/[userId]/page");
const { PersonProfile } = await import("@/app/(app)/people/[userId]/_components/person-profile");

const run: NewEventRow = {
  title: "Sunrise run",
  kind: "Group run",
  venue: "Entoto Park gate",
  area: "Gullele",
  latitude: 9.08,
  longitude: 38.76,
  startsAt: new Date("2099-12-19T04:00:00Z"),
  durationMinutes: 60,
  priceSantim: 0,
  capacity: 20,
  organizerId: "host",
};
const PAST = { title: "Finished run", startsAt: new Date("2026-01-10T04:00:00Z") };

const props = (userId: string, search: Record<string, string> = {}) => ({ params: Promise.resolve({ userId }), searchParams: Promise.resolve(search) });
const show = async (userId: string, search?: Record<string, string>) => render(await PersonProfile(props(userId, search)));

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
});
beforeEach(async () => {
  await db.delete(events);
  await db.delete(users);
  await addPeople(db, { ...person("host", "Selam Tesfaye", "selam@example.com"), createdAt: new Date("2025-11-20T09:00:00Z") }, "guest");
  signedInUser.mockResolvedValue(null);
});
afterAll(() => close());

describe("PersonProfile", () => {
  it("shows a visitor the host's name, record and upcoming events, never their email", async () => {
    const [past] = await db.insert(events).values({ ...run, ...PAST }).returning();
    await db.insert(events).values([run, { ...run, title: "Members' run", membersOnly: true }]);
    await db.insert(bookings).values({ eventId: past.id, userId: "guest", spots: 3, status: "confirmed", checkedInAt: PAST.startsAt });
    const { container } = await show("host");

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Selam Tesfaye");
    expect(screen.getByText("On Meda since November 2025")).toBeInTheDocument();
    expect(screen.getByText("Events hosted").nextElementSibling).toHaveTextContent("1");
    expect(screen.getByText("Guests checked in").nextElementSibling).toHaveTextContent("3");
    expect(within(screen.getByRole("region", { name: "Events" })).getAllByRole("heading").map((title) => title.textContent)).toEqual(["Sunrise run"]);
    expect(container).not.toHaveTextContent("selam@example.com");
    expect(screen.queryByText("This is how other people see you.")).toBeNull();
    expect(screen.getByRole("link", { name: "Past" })).toHaveAttribute("href", "/people/host?view=past");
  });

  it("opens on past events when nothing is coming up, and says so when asked for upcoming", async () => {
    await db.insert(events).values({ ...run, ...PAST });
    const { unmount } = await show("host");
    expect(screen.getByRole("link", { name: "Past" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Finished run" })).toBeInTheDocument();
    unmount();

    await show("host", { view: "upcoming" });
    expect(screen.getByText("No upcoming events right now.")).toBeInTheDocument();
  });

  it("tells the host it's their own", async () => {
    await db.insert(events).values(run);
    signedInUser.mockResolvedValue({ id: "host", name: "Selam Tesfaye", email: "selam@example.com" });
    await show("host");
    expect(screen.getByRole("link", { name: "Go to your profile" })).toHaveAttribute("href", "/profile");
  });

  it("is not found for unknown people, malformed ids and people without a public event, in the metadata too", async () => {
    await db.insert(events).values({ ...run, membersOnly: true });
    for (const userId of ["nobody", "a b", "host"]) {
      await expect(show(userId), userId).rejects.toThrow("NOT_FOUND");
      await expect(generateMetadata(props(userId)), userId).rejects.toThrow("NOT_FOUND");
    }
  });

  it("is titled with the name and left out of search engines", async () => {
    await db.insert(events).values(run);
    expect(await generateMetadata(props("host"))).toEqual({ title: "Selam Tesfaye · Meda", robots: { index: false } });
  });
});
