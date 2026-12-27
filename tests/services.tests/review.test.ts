// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { adminActions, events, notifications } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";

let db: Database;
let close: () => Promise<void>;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() } }));
const notifyOwner = vi.hoisted(() => vi.fn());
vi.mock("@/lib/notify-owner", () => ({ notifyOwner }));

const { clearEventReview, loadEventsInReview } = await import("@/lib/review/service");

const now = new Date("2026-12-19T12:00:00Z");
const base = {
  title: "Gala night",
  kind: "music",
  venue: "Millennium Hall",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-31T17:00:00Z"),
  durationMinutes: 180,
  priceSantim: 150_000,
  capacity: 100,
  organizerId: "rv-host",
};

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "rv-host");
});
afterAll(async () => {
  await close();
});

describe("clearEventReview", () => {
  it("lets a held event go live, tells the host, logs it and emails the owner", async () => {
    const [{ id }] = await db.insert(events).values({ ...base, reviewHeldAt: now, reviewFlags: ["new-account-high-price"] }).returning({ id: events.id });
    expect((await loadEventsInReview()).map((event) => event.eventId)).toEqual([id]);

    expect(await clearEventReview({ adminId: "admin-1", eventId: id, now })).toEqual({ ok: true });
    expect((await db.select({ heldAt: events.reviewHeldAt }).from(events).where(eq(events.id, id)))[0].heldAt).toBeNull();
    expect(await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications)).toEqual([{ userId: "rv-host", kind: "event_review_cleared" }]);
    expect(await db.select({ action: adminActions.action, targetId: adminActions.targetId }).from(adminActions)).toEqual([{ action: "clear_review", targetId: id }]);
    expect(notifyOwner).toHaveBeenCalledWith(expect.objectContaining({ subject: "Event live after review: Gala night" }), expect.anything());
    expect(await loadEventsInReview()).toEqual([]);

    // A second click changes nothing.
    expect(await clearEventReview({ adminId: "admin-1", eventId: id, now })).toEqual({ ok: false, reason: "not-held" });
    expect(await db.select().from(adminActions)).toHaveLength(1);
  });

  it("says when the event doesn't exist", async () => {
    expect(await clearEventReview({ adminId: "admin-1", eventId: "not-a-uuid", now })).toEqual({ ok: false, reason: "no-event" });
    expect(await clearEventReview({ adminId: "admin-1", eventId: "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f", now })).toEqual({ ok: false, reason: "no-event" });
  });
});
