// @vitest-environment node
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, notifications, payments, userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { EmailMessage } from "@/lib/email/send-email";

let db: Database;
let close: () => Promise<void>;
const sent: EmailMessage[] = [];
const reportError = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
const notifyOwner = vi.hoisted(() => vi.fn());
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError }));
vi.mock("@/lib/email/app-sender", () => ({
  appEmailSender: () => async (message: EmailMessage) => {
    sent.push(message);
    return { id: String(sent.length) };
  },
}));

const { cancelEvent, loadManageView, messageGuests, saveEventEdit } = await import("@/lib/events/service");

const startsAt = new Date("2099-12-19T13:00:00Z");
const input = {
  title: "Friday night 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt,
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 10,
};
const now = new Date("2099-12-18T10:00:00Z");

describe("host manage service", () => {
  let eventId: string;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
  });
  beforeEach(async () => {
    sent.length = 0;
    vi.clearAllMocks();
    await db.delete(payments);
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(userProfiles);
    [{ id: eventId }] = await db.insert(events).values({ ...input, organizerId: "host" }).returning({ id: events.id });
    const [paid] = await db
      .insert(bookings)
      .values([
        { eventId, userId: "paid", spots: 2, status: "confirmed" },
        { eventId, userId: "free", spots: 1, status: "confirmed" },
        { eventId, userId: "no-email", spots: 1, status: "confirmed" },
      ])
      .returning({ id: bookings.id });
    await db.insert(payments).values({ txRef: "meda-p", bookingId: paid.id, eventId, userId: "paid", amountSantim: 30000, spots: 2, status: "paid" });
    await db.insert(userProfiles).values([
      { userId: "paid", name: "Abebe", email: "abebe@example.com" },
      { userId: "free", name: "Tirunesh", email: "tirunesh@example.com" },
      { userId: "no-email", name: "Haile" },
    ]);
  });
  afterAll(async () => {
    await close();
  });

  it("shows the host the attendees, and nobody else anything", async () => {
    expect((await loadManageView({ eventId, hostId: "host", now }))?.attendees).toHaveLength(3);
    expect(await loadManageView({ eventId, hostId: "paid", now })).toBeNull();
  });

  it("emails guests Meda has an address for when the time moves", async () => {
    await saveEventEdit({ eventId, hostId: "host", input: { ...input, startsAt: new Date("2099-12-19T15:00:00Z") }, now });
    expect(sent.map((message) => [message.to, message.subject]).sort()).toEqual([
      ["abebe@example.com", "Changed: Friday night 5-a-side"],
      ["tirunesh@example.com", "Changed: Friday night 5-a-side"],
    ]);
  });

  it("cancels: emails everyone, mentions a refund only to who paid, and alerts the owner", async () => {
    expect(await cancelEvent({ eventId, hostId: "host", now })).toMatchObject({ ok: true, refundDue: ["meda-p"] });
    const byTo = Object.fromEntries(sent.map((message) => [message.to, message.text]));
    expect(byTo["abebe@example.com"]).toContain("refunded");
    expect(byTo["tirunesh@example.com"]).not.toContain("refunded");
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: "payments.refund_due" }));
  });

  it("messages everyone holding spots, and refuses an empty note", async () => {
    expect(await messageGuests({ eventId, hostId: "host", note: "  Bring a dark shirt ", now })).toEqual({ ok: true, sent: 3 });
    // "no-email" has no address, so two emails go out; all three get it in the app.
    expect(sent).toHaveLength(2);
    expect(sent[0].text).toContain("\nBring a dark shirt\n");
    // Everyone holding spots also gets it in the app, email or not.
    expect((await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications)).map((row) => `${row.userId}:${row.kind}`).sort()).toEqual([
      "free:host_message",
      "no-email:host_message",
      "paid:host_message",
    ]);
    expect(await messageGuests({ eventId, hostId: "host", note: "   ", now })).toEqual({ ok: false, reason: "empty" });
    expect(await messageGuests({ eventId, hostId: "paid", note: "hi", now })).toEqual({ ok: false, reason: "not-host" });
  });
});
