import type { ReactNode } from "react";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { accountBans, bookings, directPayments, eventReports, events, groupMembers, groups, hostMessages, organizations, users, type NewEventRow } from "@/lib/db/schema";
import { addPeople, person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";

// A real (in-memory) database with every migration applied, and whoever is signed in.
let db: Database;
let close: () => Promise<void>;
// These legacy screen fixtures model enabled payments; actual flag boundaries are tested separately.
vi.mock("@/components/feature-flags/provider", () => ({ FeatureGate: ({ children }: { children: ReactNode }) => children }));
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/(app)/events/[eventId]/actions", () => ({ bookSpotsAction: vi.fn(), cancelBookingAction: vi.fn(), payBookingAction: vi.fn(), reportEventAction: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));

const { generateMetadata } = await import("@/app/(app)/events/[eventId]/page");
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
  ({ db, close } = await createTestDb({ openPublicSide: true }));
});

beforeEach(async () => {
  await db.delete(events);
  await db.delete(organizations);
  await db.delete(groups);
  await db.delete(users);
  await addPeople(db, "a", "booked", "early", "guest", "host", "left", "member");
  await db.delete(accountBans);
  signedInUser.mockResolvedValue(null);
});

afterAll(async () => {
  await close();
});

describe("EventDetails", () => {
  it("shows what, when, where, price, spots left and the host", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await addPeople(db, person("host", "Abebe Bikila"));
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

  it("shows the host card: how long they've been on Meda and their record", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    const [{ id: past }] = await db
      .insert(events)
      .values({ ...game, startsAt: new Date("2026-01-10T13:00:00Z") })
      .returning({ id: events.id });
    await addPeople(db, { ...person("host", "Abebe Bikila"), createdAt: new Date("2025-11-20T09:00:00Z") });
    await db.insert(bookings).values({ eventId: past, userId: "a", spots: 3, status: "confirmed", checkedInAt: new Date("2026-01-10T13:05:00Z") });

    await show(id);

    const card = within(screen.getByRole("region", { name: "Your host" }));
    expect(card.getByText("Abebe Bikila")).toBeInTheDocument();
    expect(card.getByText("On Meda since November 2025")).toBeInTheDocument();
    expect(card.getByText("Events hosted").nextElementSibling).toHaveTextContent("1");
    expect(card.getByText("Guests checked in").nextElementSibling).toHaveTextContent("3");
  });

  it("opens the host's public profile from the card, unless they have none", async () => {
    await addPeople(db, person("host", "Abebe Bikila"));
    const [members] = await db.insert(events).values({ ...game, membersOnly: true }).returning({ id: events.id });
    await show(members.id);
    expect(screen.queryByRole("link", { name: "Abebe Bikila" })).toBeNull();
    cleanup();

    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await show(id);
    expect(screen.getByRole("link", { name: "Abebe Bikila" })).toHaveAttribute("href", "/people/host");
  });

  it("tells guests when the host has no finished events yet, and links group members to the verified group", async () => {
    const [group] = await db
      .insert(groups)
      .values({ name: "Bole Lions", kind: "team", createdBy: "host", verifiedAt: new Date("2026-12-01T00:00:00Z") })
      .returning({ id: groups.id });
    const [{ id }] = await db.insert(events).values({ ...game, groupId: group.id }).returning({ id: events.id });
    await addPeople(db, person("host", "Abebe Bikila"));
    // Guests checked in at an event that hasn't finished yet don't make the host any less new.
    await db.insert(bookings).values({ eventId: id, userId: "early", spots: 2, status: "confirmed", checkedInAt: new Date("2026-12-19T09:00:00Z") });

    await show(id);

    const card = within(screen.getByRole("region", { name: "Your host" }));
    expect(card.getByText("New on Meda: this host has no finished events yet.")).toBeInTheDocument();
    expect(card.getByText(/Hosting for Bole Lions/)).toBeInTheDocument();
    expect(card.getByRole("button", { name: /^Verified/ })).toBeInTheDocument();
    // The group's page is for members only: a visitor gets no link to a 404.
    expect(card.queryByRole("link", { name: "See the group" })).not.toBeInTheDocument();
    cleanup();

    await db.insert(groupMembers).values({ groupId: group.id, userId: "member", role: "member" });
    signedInUser.mockResolvedValue({ id: "member", name: "Member", email: "member@example.com" });
    await show(id);
    expect(screen.getByRole("link", { name: "See the group" })).toHaveAttribute("href", `/my-groups/${group.id}`);
  });

  it("names an unknown host plainly, with no record", async () => {
    const [{ id }] = await db.insert(events).values({ ...game, organizerId: null }).returning({ id: events.id });

    await show(id);

    const card = within(screen.getByRole("region", { name: "Your host" }));
    expect(card.getByText("A Meda host")).toBeInTheDocument();
    expect(card.queryByText("Events hosted")).not.toBeInTheDocument();
  });

  it("lets signed-in guests report the event, but not the host or signed-out visitors (issue #85)", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await show(id);
    expect(screen.queryByText("Report this event")).not.toBeInTheDocument();
    cleanup();

    signedInUser.mockResolvedValue({ id: "host", name: "Abebe Bikila", email: "abebe@example.com" });
    await show(id);
    expect(screen.queryByText("Report this event")).not.toBeInTheDocument();
    cleanup();

    signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "guest@example.com" });
    await show(id);
    expect(screen.getByText("Report this event")).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "It looks fake or like a scam" })).toBeInTheDocument();
    cleanup();

    await db.insert(eventReports).values({ eventId: id, reporterId: "guest", reason: "fake", reporterBooked: false });
    await show(id);
    expect(screen.getByText("You reported this event. Meda will look into it.")).toHaveAttribute("role", "status");
  });

  it("offers no booking while reports have paused sales", async () => {
    const [{ id }] = await db.insert(events).values({ ...game, salesPausedAt: new Date("2026-12-01T00:00:00Z") }).returning({ id: events.id });
    signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "guest@example.com" });
    await show(id);
    expect(screen.getByText("Guests reported this event, so Meda paused bookings and payments while it looks into it.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Book/ })).not.toBeInTheDocument();
  });

  it("says a held event is being checked: to the host, to guests and to visitors (issue #86)", async () => {
    const [{ id }] = await db.insert(events).values({ ...game, reviewHeldAt: new Date("2026-12-01T00:00:00Z"), reviewFlags: ["new-account-high-price"] }).returning({ id: events.id });
    signedInUser.mockResolvedValue({ id: "host", name: "Abebe", email: "a@example.com" });
    await show(id);
    expect(screen.getByText(/Meda is checking this event before it goes live/)).toHaveAttribute("role", "status");
    cleanup();

    signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "guest@example.com" });
    await show(id);
    expect(screen.getByText("Meda is checking this event before it takes bookings. Check back soon.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Book/ })).not.toBeInTheDocument();
    cleanup();

    signedInUser.mockResolvedValue(null);
    await show(id);
    expect(screen.getByText("Meda is checking this event before it takes bookings. Check back soon.")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Sign in to book" })).not.toBeInTheDocument();
  });

  it("asks signed-out visitors to sign in to book", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await show(id);
    expect(screen.getByRole("link", { name: "Sign in to book" })).toHaveAttribute("href", `/auth/sign-in?next=${encodeURIComponent(`/events/${id}`)}`);
  });

  it("tells the host they're hosting instead of offering to book", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    signedInUser.mockResolvedValue({ id: "host", name: "Abebe", email: "a@example.com" });
    await show(id);
    expect(screen.getByText("You're hosting this event.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Check people in" })).toHaveAttribute("href", `/events/${id}/check-in`);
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

  it("offers a signed-in guest the spot picker and a book button", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
    await show(id);
    expect(screen.getByRole("button", { name: "Book 1 spot" })).toBeInTheDocument();
    expect(screen.getByTestId("booking-total")).toHaveTextContent("150 ETB");
    expect(screen.getByText(/pay with Chapa next/)).toBeInTheDocument();
  });

  it("shows a guest their booking with a way to cancel, even when the event is full", async () => {
    const [{ id }] = await db.insert(events).values({ ...game, capacity: 2 }).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: id, userId: "guest", spots: 2, status: "confirmed" });
    signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
    await show(id);
    expect(screen.getByText("You've booked 2 spots.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Cancel booking" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show ticket" })).toHaveAttribute("href", expect.stringMatching(/^\/tickets\/[0-9a-f-]{36}$/));
    expect(screen.queryByText("This event is full.")).not.toBeInTheDocument();
  });

  it("tells a checked-in guest they're checked in, with the time, instead of offering Cancel", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await db.insert(bookings).values({
      eventId: id,
      userId: "guest",
      spots: 1,
      status: "confirmed",
      checkedInAt: new Date("2099-12-19T12:40:00Z"),
    });
    signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
    await show(id);
    expect(screen.getByText("You're checked in.")).toBeInTheDocument();
    expect(screen.getByText(/^Checked in at .+\.$/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Show ticket" })).toBeInTheDocument();
  });

  it("shows a held paid booking as waiting for payment, and ignores an expired hold", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await db.insert(bookings).values({
      eventId: id,
      userId: "guest",
      spots: 1,
      status: "pending",
      holdExpiresAt: new Date(Date.now() + 10 * 60_000),
    });
    signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
    await show(id);
    expect(screen.getByText("1 spot held for you.")).toBeInTheDocument();
    expect(screen.getByText(/Waiting for payment\. The hold ends at/)).toBeInTheDocument();
    expect(screen.getByRole("timer")).toHaveTextContent(/^(10:00|9:5\d) left to pay$/);
    expect(screen.getByRole("button", { name: "Pay 150 ETB with Chapa" })).toBeInTheDocument();
    // The buyer guarantee sits next to the pay button (issue #87).
    expect(screen.getByText(/Covered by Meda's buyer guarantee/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "How it works" })).toHaveAttribute("href", "/buyer-guarantee");

    await db.update(bookings).set({ holdExpiresAt: new Date(Date.now() - 60_000) });
    document.body.innerHTML = "";
    await show(id);
    expect(screen.getByRole("button", { name: "Book 1 spot" })).toBeInTheDocument();
    expect(screen.getByText("10 of 10 left")).toBeInTheDocument();
  });

  it("lets a guest of a banned host cancel a held booking, but not pay for it", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: id, userId: "guest", spots: 1, status: "pending", holdExpiresAt: new Date(Date.now() + 10 * 60_000) });
    await db.insert(accountBans).values({ userId: "host", reason: "Fake events", bannedBy: "admin", bannedAt: new Date() });
    signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
    await show(id);
    expect(screen.getByText(/host was removed from Meda, so it can't take payments/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Pay / })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancel/ })).toBeInTheDocument();
  });

  it("closes booking once the event starts, but still shows a guest their booking without Cancel", async () => {
    const running = { ...game, startsAt: new Date(Date.now() - 30 * 60_000), durationMinutes: 180 };
    const [{ id }] = await db.insert(events).values(running).returning({ id: events.id });
    signedInUser.mockResolvedValue({ id: "guest", name: "Tirunesh", email: "t@example.com" });
    await show(id);
    expect(screen.getByText("This event has started, so booking is closed.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Book/ })).not.toBeInTheDocument();

    await db.insert(bookings).values({ eventId: id, userId: "guest", spots: 1, status: "confirmed" });
    document.body.innerHTML = "";
    await show(id);
    expect(screen.getByText("You've booked 1 spot.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Cancel booking" })).not.toBeInTheDocument();
  });

  it("shows the host's latest messages to people who booked and to the host, but not to anyone else", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    await db.insert(bookings).values([
      { eventId: id, userId: "booked", spots: 1, status: "confirmed" },
      { eventId: id, userId: "left", spots: 1, status: "cancelled" },
    ]);
    await db.insert(hostMessages).values([
      { eventId: id, hostId: "host", body: "Gates open at 3:30", createdAt: new Date("2099-12-18T09:00:00Z") },
      { eventId: id, hostId: "host", body: "Bring a dark shirt", createdAt: new Date("2099-12-18T12:00:00Z") },
    ]);
    const section = () => screen.queryByRole("region", { name: "From the host" });

    signedInUser.mockResolvedValue({ id: "booked", name: "B", email: "b@example.com" });
    await show(id);
    const items = screen.getAllByRole("listitem").filter((item) => section()?.contains(item));
    expect(items.map((item) => item.querySelector("p")?.textContent)).toEqual(["Bring a dark shirt", "Gates open at 3:30"]);
    expect(section()).toHaveTextContent("Fri, Dec 18, 3:00 PM");

    for (const viewer of [null, { id: "left", name: "L", email: "l@example.com" }, { id: "stranger", name: "S", email: "s@example.com" }]) {
      document.body.innerHTML = "";
      signedInUser.mockResolvedValue(viewer);
      await show(id);
      expect(section()).not.toBeInTheDocument();
    }

    document.body.innerHTML = "";
    signedInUser.mockResolvedValue({ id: "host", name: "H", email: "h@example.com" });
    await show(id);
    expect(section()).toHaveTextContent("Bring a dark shirt");
  });

  it("hides a private event from everyone but guests who booked and admins, in its metadata too (MED-19)", async () => {
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
    const [{ id }] = await db.insert(events).values({ ...game, organizationId, visibility: "private" }).returning({ id: events.id });
    await addPeople(db, { id: "admin", name: "Admin", email: "admin@example.com", role: "admin", twoFactorEnabled: true });
    await db.insert(bookings).values({ eventId: id, userId: "guest", spots: 1, status: "confirmed" });
    const metadata = () => generateMetadata({ params: Promise.resolve({ eventId: id }), searchParams: Promise.resolve({}) });

    for (const viewer of [null, { id: "stranger", name: "S", email: "s@example.com" }]) {
      signedInUser.mockResolvedValue(viewer);
      await expect(show(id)).rejects.toThrow("NOT_FOUND");
      await expect(metadata()).rejects.toThrow("NOT_FOUND");
    }

    signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "guest@example.com" });
    await show(id);
    expect(screen.getByText("You've booked 1 spot.")).toBeInTheDocument();
    expect(screen.getByText("Report this event")).toBeInTheDocument();
    expect(await metadata()).toMatchObject({ robots: { index: false } });
    cleanup();

    signedInUser.mockResolvedValue({ id: "admin", name: "Admin", email: "admin@example.com" });
    await show(id);
    expect(screen.getByText("This event is private, so it can't be booked on Meda.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Book/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Report this event")).not.toBeInTheDocument();
  });

  it("opens a link-only event for anyone, with a share preview but out of search engines (MED-19)", async () => {
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
    const [linkOnly, listed] = await db.insert(events).values([{ ...game, organizationId, visibility: "link" }, { ...game, organizationId }]).returning({ id: events.id });
    await show(linkOnly.id);
    expect(screen.getByRole("link", { name: "Sign in to book" })).toBeInTheDocument();
    const metadata = (eventId: string) => generateMetadata({ params: Promise.resolve({ eventId }), searchParams: Promise.resolve({}) });
    expect(await metadata(linkOnly.id)).toMatchObject({ robots: { index: false }, openGraph: { title: "Saturday 5-a-side" } });
    expect(await metadata(listed.id)).not.toHaveProperty("robots");
  });

  it("is a 404 for an unknown or malformed id", async () => {
    await expect(show("00000000-0000-4000-8000-000000000000")).rejects.toThrow("NOT_FOUND");
    await expect(show("nope")).rejects.toThrow("NOT_FOUND");
  });
});

it("tells a guest what to pay the partner, and that Meda doesn't cover it (MED-35)", async () => {
  const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month" }).returning({ id: organizations.id });
  const [{ id: eventId }] = await db.insert(events).values({ ...game, organizationId, payment: "direct" }).returning({ id: events.id });
  signedInUser.mockResolvedValue({ id: "guest", name: "Guest", email: "g@example.com" });
  await show(eventId);
  expect(screen.getByText(/You pay the organizer directly/)).toBeInTheDocument();
  expect(screen.queryByText(/Covered by Meda's buyer guarantee/)).toBeNull();
  cleanup();
  const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 2, status: "confirmed" }).returning({ id: bookings.id });
  await show(eventId);
  expect(screen.getByText("Pay the organizer 300 ETB.")).toBeInTheDocument();
  expect(screen.getByText(/the buyer guarantee doesn't cover it/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Show ticket" })).toBeInTheDocument();
  cleanup();
  await db.insert(directPayments).values({ eventId, bookingId, amountSantim: 10_000, method: "cash" });
  await show(eventId);
  expect(screen.getByText("You've paid the organizer 100 ETB.")).toBeInTheDocument();
  expect(screen.getByText("Pay the organizer 200 ETB.")).toBeInTheDocument();
  await db.delete(directPayments);
});
