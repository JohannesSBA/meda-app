import { render, screen, within } from "@testing-library/react";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, notifications, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { notify } from "@/lib/notifications/queries";

// A real (in-memory) database with every migration applied, and a signed-in person.
let db: Database;
let close: () => Promise<void>;
let brokenDb = false;
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({
  getDb: () => (brokenDb ? { select: () => { throw new Error("database down"); } } : db),
}));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
const report = vi.hoisted(() => vi.fn<(error: unknown, context: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { withErrorReporting: createWithErrorReporting(report as never) };
});
const redirect = vi.fn(() => {
  throw new Error("redirected");
});
vi.mock("next/navigation", () => ({ redirect, unstable_rethrow: () => {} }));
// The forms post to server actions; only their wiring matters here.
vi.mock("@/app/(app)/notifications/actions", () => ({
  markNotificationReadAction: vi.fn(),
  markAllNotificationsReadAction: vi.fn(),
}));

const { NotificationsList } = await import("@/app/(app)/notifications/_components/notifications-list");

const ME = "user-me";
const sampleEvent: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "Pickup game",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2099-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
};
let eventId: string;

async function renderList(params: Record<string, string> = {}) {
  render(await NotificationsList({ searchParams: Promise.resolve(params) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true }));
  await addPeople(db, "user-me", "someone-else");
});

beforeEach(async () => {
  brokenDb = false;
  report.mockClear();
  await db.delete(notifications);
  await db.delete(events);
  [{ id: eventId }] = await db.insert(events).values(sampleEvent).returning({ id: events.id });
  signedInUser.mockResolvedValue({ id: ME, name: "Abebe Bikila", email: "abebe@example.com" });
});

afterAll(async () => {
  await close();
});

describe("NotificationsList", () => {
  it("lists notifications newest first, marks new ones and offers to mark them read", async () => {
    const read = (await notify(db, { userId: ME, kind: "event_changed", eventId })) as string;
    await db
      .update(notifications)
      .set({ createdAt: new Date("2026-12-01T09:00:00Z"), readAt: new Date("2026-12-02T09:00:00Z") })
      .where(eq(notifications.id, read));
    await notify(db, { userId: ME, kind: "booking_confirmed", eventId });
    await notify(db, { userId: "someone-else", kind: "event_cancelled", eventId });

    await renderList();

    const items = within(screen.getByRole("region", { name: "Your notifications" })).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("NewYour booking is confirmed");
    expect(items[0]).toHaveTextContent("Saturday 5-a-side · Sat, Dec 19, Bole");
    expect(within(items[0]).getByRole("link", { name: "Saturday 5-a-side" })).toHaveAttribute("href", `/events/${eventId}`);
    expect(within(items[0]).getByRole("button", { name: "Mark “Your booking is confirmed” as read" })).toBeInTheDocument();
    expect(items[1]).toHaveTextContent("The time or place changed");
    expect(items[1]).toHaveTextContent("Sent Tue, Dec 1, 12:00 PM EAT");
    expect(within(items[1]).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Mark all as read" })).toBeInTheDocument();
  });

  it("names a host's message", async () => {
    await notify(db, { userId: ME, kind: "host_message", eventId });
    await renderList();
    expect(screen.getByRole("heading", { name: /The host sent everyone a message/ })).toBeInTheDocument();
  });

  it("hides mark all as read when everything is read", async () => {
    const id = (await notify(db, { userId: ME, kind: "payment_received", eventId })) as string;
    await db.update(notifications).set({ readAt: new Date() }).where(eq(notifications.id, id));
    await renderList();
    expect(screen.queryByRole("button", { name: "Mark all as read" })).not.toBeInTheDocument();
  });

  it("explains notifications when there are none", async () => {
    await renderList();
    expect(screen.getByRole("heading", { name: "Nothing new" })).toBeInTheDocument();
  });

  it("links to the next page, and a page past the end back to the first", async () => {
    await db.insert(notifications).values(Array.from({ length: 21 }, () => ({ userId: ME, kind: "booking_confirmed" as const, eventId })));
    await renderList();
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/notifications?page=2");

    document.body.innerHTML = "";
    await renderList({ page: "5" });
    expect(screen.getByRole("heading", { name: "Nothing on page 5" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the first page" })).toHaveAttribute("href", "/notifications");
  });

  it("reports a failed load with whose list it was, then rethrows", async () => {
    brokenDb = true;
    await expect(renderList()).rejects.toThrow("database down");
    expect(report).toHaveBeenCalledWith(expect.any(Error), { operation: "notifications.list", userId: ME, details: { page: 1 } });
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(renderList()).rejects.toThrow("redirected");
    expect(redirect).toHaveBeenCalledWith("/auth/sign-in");
  });
});
