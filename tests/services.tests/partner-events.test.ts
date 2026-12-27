// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { reserveSpots } from "@/lib/bookings/reserve";
import type { Database } from "@/lib/db/client";
import { listEventsInArea, listHappeningSoon, searchEvents } from "@/lib/events/queries";
import type { EventVisibility } from "@/lib/events/visibility";
import { bookings, directPayments, events, featureFlags, notifications, organizationMembers, organizations, payments, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { guestAtDoor } from "@/tests/support/test-arrival";
import { addPeople } from "@/tests/support/test-people";
import { countHold } from "@/tests/support/test-limits";
import { addGalleryPicture, canEditGallery, detachGalleryPicture, setGalleryCover } from "@/lib/pictures/queries";

/** Events that belong to a partner (MED-18): everyone in it runs them, and nobody else does. */

let db: Database;
let close: () => Promise<void>;
const queries: string[] = [];
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/notify-owner", () => ({ notifyOwner: vi.fn() }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, logger: { info: vi.fn(), error: vi.fn() }, reportError: vi.fn() }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender: () => undefined }));
vi.stubEnv("TICKET_SIGNING_SECRET", "a-ticket-secret-that-is-long-enough-123");

const { cancelEvent, hostEvent, loadCanOpenEvent, loadEventDetails, loadHostCard, loadManageView, messageGuests, saveEventEdit } = await import("@/lib/events/service");
const { checkInGuest, loadCheckInList } = await import("@/lib/tickets/service");
const { reportEvent } = await import("@/lib/reports/service");

const NOW = new Date("2026-12-22T12:00:00Z");
const input = {
  title: "Friday 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-25T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  capacity: 10,
};
const OUTSIDERS = ["other-owner", "guest"];

let organizationId = "";

const host = (id: string, extra: object = {}) => hostEvent({ host: { id }, input, now: NOW, asPartner: true, ...extra });
const pause = (pausedAt: Date | null) => db.update(organizations).set({ pausedAt }).where(eq(organizations.id, organizationId));
const book = (eventId: string, id: string) => reserveSpots(db, { countHold, eventId, user: { id }, spots: 1, now: NOW });

async function staffEvent(visibility: EventVisibility = "public"): Promise<string> {
  const result = await host("staff", { visibility });
  if (!result.ok) throw new Error(`hostEvent refused: ${result.reason}`);
  return result.eventId;
}

beforeAll(async () => {
  // Some loaders read the clock themselves, and the events' dates are fixed.
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
  ({ db, close } = await createTestDb({ enableChapa: true, openPublicSide: true, onQuery: (query) => queries.push(query) }));
});
beforeEach(async () => {
  await db.delete(notifications);
  await db.delete(bookings);
  await db.delete(events);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, "owner", "staff", "colleague", "other-owner", "guest", "late");
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "colleague", organizationId, role: "manager" },
    { userId: "other-owner", organizationId: other.id, role: "owner" },
  ]);
});
afterAll(async () => {
  vi.useRealTimers();
  await close();
});

it("goes by the role: a receptionist sees and checks in the guests of an event, an accountant nothing (MED-64)", async () => {
  const eventId = await staffEvent();
  const setRole = (role: "receptionist" | "accountant") => db.update(organizationMembers).set({ role }).where(eq(organizationMembers.userId, "colleague"));
  const asColleague = { eventId, hostId: "colleague", now: NOW };
  expect(await loadManageView(asColleague)).toMatchObject({ canChangeEvent: true });
  for (const role of ["receptionist", "accountant"] as const) {
    await setRole(role);
    expect(await host("colleague")).toEqual({ ok: false, reason: "not-allowed" });
    expect(await saveEventEdit({ ...asColleague, input })).toEqual({ ok: false, reason: "not-host" });
    expect(await messageGuests({ ...asColleague, note: "Hi" })).toEqual({ ok: false, reason: "not-host" });
    expect(await cancelEvent(asColleague)).toEqual({ ok: false, reason: "not-host" });
    expect(await loadCheckInList(asColleague)).toEqual(role === "receptionist" ? expect.objectContaining({ guests: [] }) : null);
    expect(await checkInGuest({ ...asColleague, arrival: guestAtDoor({ code: "nope" }) })).toMatchObject({ reason: role === "receptionist" ? "bad-code" : "not-host" });
  }
  expect(await loadManageView(asColleague)).toBeNull();
  await setRole("receptionist");
  expect(await loadManageView(asColleague)).toMatchObject({ canChangeEvent: false });
});

describe("adding a partner's event", () => {
  it("belongs to the partner with its owner as organizer, whoever adds it", async () => {
    const eventId = await staffEvent();
    const [row] = await db.select().from(events).where(eq(events.id, eventId));
    expect(row).toMatchObject({ organizationId, organizerId: "owner", visibility: "public" });
    expect(await loadHostCard("owner", organizationId)).toMatchObject({ name: "Bole pitch", eventsHosted: 0 });
  });

  it("is refused while paused, without an owner, for a group, or once removed from the partner", async () => {
    await pause(NOW);
    expect(await host("staff")).toEqual({ ok: false, reason: "paused" });
    await pause(null);
    expect(await host("staff", { group: { id: "g", membersOnly: false } })).toEqual({ ok: false, reason: "not-organizer" });
    await db.delete(organizationMembers).where(eq(organizationMembers.userId, "owner"));
    expect(await host("staff")).toEqual({ ok: false, reason: "no-owner" });
    await db.delete(organizationMembers).where(eq(organizationMembers.userId, "staff"));
    expect(await host("staff")).toEqual({ ok: false, reason: "not-partner" });
    expect(await db.select().from(events)).toEqual([]);
  });

  it("tells staff to ask the owner when the owner can't sell yet, and tells the owner what to do", async () => {
    const paid = { input: { ...input, priceSantim: 10_000 } };
    const byStaff = await host("staff", paid);
    const byOwner = await host("owner", paid);
    if (byStaff.ok || byStaff.reason !== "cannot-sell" || byOwner.ok || byOwner.reason !== "cannot-sell") throw new Error("expected both to be refused");
    expect(byStaff.errors.priceEtb).toMatch(/owner/i);
    expect(byOwner.errors.priceEtb).not.toBe(byStaff.errors.priceEtb);
  });

  it("leaves a regular account's event its own", async () => {
    const result = await host("regular", { asPartner: false });
    if (!result.ok) throw new Error(result.reason);
    expect((await loadEventDetails(result.eventId))?.event).toMatchObject({ organizerId: "regular", organizationId: null });
  });
});

describe("running a partner's event", () => {
  it("is open to everyone in the partner, not to anyone else", async () => {
    const eventId = await staffEvent();
    await book(eventId, "guest");
    const [{ id: bookingId }] = await db.select().from(bookings);
    const edited = { ...input, title: "Moved game" };

    for (const id of OUTSIDERS) {
      expect(await loadManageView({ eventId, hostId: id, now: NOW })).toBeNull();
      expect(await saveEventEdit({ eventId, hostId: id, input: edited, now: NOW })).toEqual({ ok: false, reason: "not-host" });
      expect(await messageGuests({ eventId, hostId: id, note: "Hi", now: NOW })).toEqual({ ok: false, reason: "not-host" });
      expect(await cancelEvent({ eventId, hostId: id, now: NOW })).toEqual({ ok: false, reason: "not-host" });
      expect(await loadCheckInList({ eventId, hostId: id, now: NOW })).toBeNull();
      expect(await checkInGuest({ eventId, hostId: id, arrival: guestAtDoor({ bookingId }), now: NOW })).toEqual({ ok: false, reason: "not-host" });
      expect(await canEditGallery(db, { kind: "event", id: eventId }, id)).toBe(false);
    }

    expect((await loadManageView({ eventId, hostId: "colleague", now: NOW }))?.attendees).toHaveLength(1);
    expect(await saveEventEdit({ eventId, hostId: "colleague", input: edited, now: NOW })).toMatchObject({ ok: true });
    expect(await messageGuests({ eventId, hostId: "owner", note: "Bring water", now: NOW })).toEqual({ ok: true, sent: 1 });
    expect(await checkInGuest({ eventId, hostId: "colleague", arrival: guestAtDoor({ bookingId }), now: NOW })).toMatchObject({ ok: true });
    expect(await canEditGallery(db, { kind: "event", id: eventId }, "colleague")).toBe(true);
    expect(await cancelEvent({ eventId, hostId: "colleague", now: NOW })).toMatchObject({ ok: true });
  });

  it("ends for someone the moment they're removed", async () => {
    const eventId = await staffEvent();
    await db.delete(organizationMembers).where(eq(organizationMembers.userId, "staff"));
    expect(await loadManageView({ eventId, hostId: "staff", now: NOW })).toBeNull();
    expect(await cancelEvent({ eventId, hostId: "staff", now: NOW })).toEqual({ ok: false, reason: "not-host" });
  });

  it("holds the partner's row, then the event's, so nobody is removed halfway through a change", async () => {
    const pictureId = "5b0c8f4e-1d2a-4c3b-9e8f-7a6b5c4d3e2f";
    const gallery = (eventId: string) => ({ owner: { kind: "event" as const, id: eventId }, userId: "staff", pictureId });
    const changes: ((eventId: string) => Promise<unknown>)[] = [
      (eventId) => addGalleryPicture(db, { ...gallery(eventId), id: pictureId, storageKey: "events/one.webp", contentType: "image/webp", now: NOW }),
      (eventId) => setGalleryCover(db, gallery(eventId)),
      (eventId) => detachGalleryPicture(db, gallery(eventId)),
      (eventId: string) => saveEventEdit({ eventId, hostId: "staff", input, now: NOW }),
      (eventId: string) => messageGuests({ eventId, hostId: "staff", note: "Hi", now: NOW }),
      (eventId: string) => cancelEvent({ eventId, hostId: "staff", now: NOW }),
    ];
    const eventId = await staffEvent();
    for (const change of changes) {
      queries.length = 0;
      expect([true, "ok", expect.objectContaining({ ok: true })]).toContainEqual(await change(eventId));
      const held = queries.findIndex((query) => /from "organizations".*for share/.test(query));
      const membership = queries.findIndex((query, index) => index > held && query.includes('from "organization_members"'));
      const event = queries.findIndex((query) => /from "events".*for update/.test(query));
      expect(held).toBeGreaterThanOrEqual(0);
      expect(membership).toBeGreaterThan(held);
      expect(event).toBeGreaterThan(membership);
    }
  });

  it("holds the partner's row through a check-in too", async () => {
    const eventId = await staffEvent();
    await book(eventId, "guest");
    const [{ id: bookingId }] = await db.select().from(bookings);
    queries.length = 0;
    expect(await checkInGuest({ eventId, hostId: "staff", arrival: guestAtDoor({ bookingId }), now: NOW })).toMatchObject({ ok: true });
    const position = (pattern: RegExp) => queries.findIndex((query) => pattern.test(query));
    const [begin, held, arrival, commit] = [/^begin/i, /from "organizations".*for share/, /^update "bookings"/, /^commit/i].map(position);
    expect(held).toBeGreaterThanOrEqual(0);
    expect(arrival).toBeGreaterThan(held);
    // Transaction statements aren't always logged; when they are, both steps sit inside one.
    if (begin >= 0 && commit >= 0) expect([begin < held, arrival < commit]).toEqual([true, true]);
  });

  it("can't be booked or reported by the partner's own people", async () => {
    const eventId = await staffEvent();
    for (const id of ["owner", "colleague"]) {
      expect(await book(eventId, id)).toMatchObject({ ok: false, reason: "host" });
      expect(await reportEvent({ userId: id, eventId, reason: "fake", note: "", now: NOW, policy: { pauseThreshold: 3, perDay: 5 } })).toEqual({ ok: false, reason: "host" });
    }
  });
});

it("takes no new bookings while the partner is paused, but still admits guests already booked", async () => {
  const eventId = await staffEvent();
  expect(await book(eventId, "guest")).toMatchObject({ ok: true });
  await pause(NOW);
  expect((await loadEventDetails(eventId))?.partnerPaused).toBe(true);
  expect(await book(eventId, "late")).toMatchObject({ ok: false, reason: "partner-paused" });
  const [{ id: bookingId }] = await db.select().from(bookings);
  expect((await loadCheckInList({ eventId, hostId: "staff", now: NOW }))?.guests).toHaveLength(1);
  expect(await checkInGuest({ eventId, hostId: "staff", arrival: guestAtDoor({ bookingId }), now: NOW })).toMatchObject({ ok: true });
  await pause(null);
  expect(await book(eventId, "late")).toMatchObject({ ok: true });
});

describe("who can see a partner's event (MED-19)", () => {
  const visibilityOf = async (eventId: string) => (await db.select().from(events).where(eq(events.id, eventId)))[0].visibility;
  const canOpen = async (eventId: string, userId: string | null) => {
    const [event] = await db.select().from(events).where(eq(events.id, eventId));
    return loadCanOpenEvent(event, userId);
  };
  const AREA = { south: 8, north: 10, west: 38, east: 39 };
  const listed = async () => [
    (await searchEvents(db, { query: "", now: NOW })).items.length,
    (await listEventsInArea(db, { bounds: AREA, now: NOW, limit: 10 })).length,
    (await listHappeningSoon(db, { userId: "guest", now: NOW, limit: 10 })).length,
  ];

  it("starts private unless the partner chose otherwise, while everyone else's stay public", async () => {
    const quiet = await host("staff");
    const regular = await host("regular", { asPartner: false, visibility: "private" });
    if (!quiet.ok || !regular.ok) throw new Error("expected both to be added");
    expect(await visibilityOf(quiet.eventId)).toBe("private");
    expect(await visibilityOf(regular.eventId)).toBe("public");
    await saveEventEdit({ eventId: regular.eventId, hostId: "regular", input, visibility: "private", now: NOW });
    expect(await visibilityOf(regular.eventId)).toBe("public");
    // The database holds the line too.
    await expect(db.update(events).set({ visibility: "link" }).where(eq(events.id, regular.eventId))).rejects.toThrow();
  });

  it("lists only public events in search, on the map and on the dashboard", async () => {
    const eventId = await staffEvent("private");
    expect(await listed()).toEqual([0, 0, 0]);
    await saveEventEdit({ eventId, hostId: "staff", input, visibility: "link", now: NOW });
    expect(await listed()).toEqual([0, 0, 0]);
    await saveEventEdit({ eventId, hostId: "staff", input, visibility: "public", now: NOW });
    expect(await listed()).toEqual([1, 1, 1]);
    // An edit that doesn't say leaves it as it was.
    await saveEventEdit({ eventId, hostId: "staff", input, now: NOW });
    expect(await visibilityOf(eventId)).toBe("public");
  });

  it("can't be opened, booked or reported by outsiders while private", async () => {
    const eventId = await staffEvent("private");
    await addPeople(db, { id: "admin", name: "Admin", email: "admin@example.com", role: "admin", twoFactorEnabled: true });
    for (const id of [null, ...OUTSIDERS]) expect(await canOpen(eventId, id)).toBe(false);
    for (const id of ["owner", "colleague", "admin"]) expect(await canOpen(eventId, id)).toBe(true);
    expect(await book(eventId, "guest")).toEqual({ ok: false, reason: "not-found" });
    const report = { userId: "guest", name: "Guest", eventId, reason: "fake", note: "", now: NOW, policy: { pauseThreshold: 3, perDay: 5 } };
    expect(await reportEvent(report)).toEqual({ ok: false, reason: "not-found" });
  });

  it("books from its link, and stays open to guests who booked once it turns private", async () => {
    const eventId = await staffEvent("link");
    expect(await canOpen(eventId, null)).toBe(true);
    expect(await book(eventId, "guest")).toMatchObject({ ok: true });
    await saveEventEdit({ eventId, hostId: "staff", input, visibility: "private", now: NOW });
    expect(await canOpen(eventId, "guest")).toBe(true);
    expect(await canOpen(eventId, "late")).toBe(false);
    expect(await book(eventId, "late")).toEqual({ ok: false, reason: "not-found" });
    await cancelEvent({ eventId, hostId: "staff", now: NOW });
    expect(await canOpen(eventId, "guest")).toBe(true);
  });
});

describe("paying the partner directly (MED-35)", () => {
  const paid = { ...input, priceSantim: 15_000, payment: "direct" as const };
  const sellOnline = (enabled: boolean) => db.update(featureFlags).set({ enabled }).where(eq(featureFlags.key, "chapa_payments"));

  it("publishes with Chapa off and no bank account, and books at once", async () => {
    await sellOnline(false);
    const result = await host("staff", { input: paid, visibility: "link" });
    if (!result.ok) throw new Error(result.reason);
    expect(result.inReview).toEqual([]);
    expect(await book(result.eventId, "guest")).toMatchObject({ ok: true, status: "confirmed", holdExpiresAt: null, totalSantim: 15_000 });
    // The same event online needs Chapa.
    expect(await host("staff", { input: { ...paid, payment: "online" } })).toMatchObject({ ok: false, reason: "cannot-sell" });
    await sellOnline(true);
  });

  it("is refused for a regular account, by the server and by the database", async () => {
    expect(await host("guest", { input: paid, asPartner: false })).toEqual({ ok: false, reason: "cannot-sell", errors: { payment: "Only partner accounts can take payment directly." } });
    const own = await host("guest", { asPartner: false });
    if (!own.ok) throw new Error(own.reason);
    expect(await saveEventEdit({ eventId: own.eventId, hostId: "guest", input: paid, now: NOW })).toMatchObject({ ok: false, errors: { payment: expect.any(String) } });
    await expect(db.update(events).set({ priceSantim: 15_000, payment: "direct" }).where(eq(events.id, own.eventId))).rejects.toThrow();
  });

  it("checks the owner may sell when it moves online, and a free event has no way to pay", async () => {
    const result = await host("staff", { input: paid });
    if (!result.ok) throw new Error(result.reason);
    const edit = (change: object) => saveEventEdit({ eventId: result.eventId, hostId: "staff", input: { ...paid, ...change }, now: NOW });
    expect(await edit({ payment: "online" })).toMatchObject({ ok: false, errors: { priceEtb: expect.any(String) } });
    expect(await edit({ priceSantim: 20_000, capacity: 40 })).toMatchObject({ ok: true, inReview: [] });
    expect(await edit({ priceSantim: 0, payment: "online" })).toMatchObject({ ok: true });
  });

  it("moves without waiting for an admin, even with guests booked", async () => {
    const result = await host("staff", { input: paid, visibility: "link" });
    if (!result.ok) throw new Error(result.reason);
    expect(await book(result.eventId, "guest")).toMatchObject({ ok: true, status: "confirmed" });
    const startsAt = new Date(paid.startsAt.getTime() + 60 * 60 * 1000);
    expect(await saveEventEdit({ eventId: result.eventId, hostId: "staff", input: { ...paid, startsAt, venue: "Another pitch" }, now: NOW })).toMatchObject({ ok: true, inReview: [] });
    const [row] = await db.select({ heldAt: events.reviewHeldAt }).from(events).where(eq(events.id, result.eventId));
    expect(row.heldAt).toBeNull();
  });

  it("can't start on an event where someone went to pay on Meda, even after their hold ran out", async () => {
    const result = await host("staff", { input: paid, visibility: "link" });
    if (!result.ok) throw new Error(result.reason);
    const { eventId } = result;
    await db.update(events).set({ payment: "online" }).where(eq(events.id, eventId));
    const lapsed = { status: "cancelled", holdExpiresAt: NOW, cancelledAt: NOW } as const;
    const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, ...lapsed }).returning({ id: bookings.id });
    await db.insert(payments).values({ txRef: "late", bookingId, eventId, userId: "guest", amountSantim: 15_000, spots: 1, status: "initialized" });
    expect(await saveEventEdit({ eventId, hostId: "staff", input: paid, now: NOW })).toMatchObject({ ok: false, errors: { payment: expect.stringContaining("gone to pay") } });
    await db.delete(payments);
    expect(await saveEventEdit({ eventId, hostId: "staff", input: paid, now: NOW })).toMatchObject({ ok: true });
  });

  it("can't move online while the partner still has a cancelled guest's money", async () => {
    // Free, so no rule about selling online is in the way.
    const result = await host("staff", { input: paid, visibility: "link" });
    if (!result.ok) throw new Error(result.reason);
    const { eventId } = result;
    const cancelled = { status: "cancelled", cancelledAt: NOW } as const;
    const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, ...cancelled }).returning({ id: bookings.id });
    await db.insert(directPayments).values({ eventId, bookingId, amountSantim: 15_000, method: "cash" });
    const goFree = () => saveEventEdit({ eventId, hostId: "staff", input: { ...paid, priceSantim: 0, payment: "online" }, now: NOW });
    expect(await goFree()).toMatchObject({ ok: false, errors: { payment: expect.stringContaining("paid") } });
    await db.update(directPayments).set({ undoneAt: NOW });
    expect(await goFree()).toMatchObject({ ok: true });
    await db.delete(directPayments);
  });
});
