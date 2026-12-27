// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addHandBooking, cancelHandBooking, changeHandBooking } from "@/lib/bookings/by-hand";
import { reserveSpots } from "@/lib/bookings/reserve";
import type { Database } from "@/lib/db/client";
import { bookings, events, notifications, organizationContacts, organizationMembers, organizations, users, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import { cancelHostedEvent, editHostedEvent, listAttendees, postHostMessage } from "@/lib/events/manage";
import { countHold } from "@/tests/support/test-limits";
import { listWorkspaceGuests } from "@/lib/organizations/guest-queries";
import { parseEventsFilter } from "@/lib/organizations/event-filter";
import { listWorkspaceBookings, listWorkspaceEvents } from "@/lib/organizations/workspace-queries";
import { listGuests } from "@/lib/tickets/queries";

const NOW = new Date("2026-12-22T12:00:00Z");
const game = {
  title: "Friday 5-a-side",
  kind: "5-a-side" as const,
  venue: "Bole pitch",
  area: "Bole",
  latitude: 8.99,
  longitude: 38.78,
  startsAt: new Date("2026-12-25T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 0,
  capacity: 5,
};
const KEBEDE = { name: "Kebede", phone: "+251911234567", email: null, notes: null };

let db: Database;
let close: () => Promise<void>;
const queries: string[] = [];
let organizationId: string;
let eventId: string;

const addEvent = async (overrides: Partial<NewEventRow> = {}) =>
  (await db.insert(events).values({ ...game, organizerId: "owner", organizationId, visibility: "private", ...overrides }).returning({ id: events.id }))[0].id;
const add = (overrides: Partial<Parameters<typeof addHandBooking>[1]> = {}) => addHandBooking(db, { eventId, actorId: "staff", contact: KEBEDE, spots: 2, now: NOW, ...overrides });
const rows = () => db.select().from(bookings).orderBy(bookings.createdAt);
const onlyId = async () => (await rows())[0].id;

beforeAll(async () => {
  ({ db, close } = await createTestDb({ openPublicSide: true, onQuery: (query) => queries.push(query) }));
});
beforeEach(async () => {
  await db.delete(notifications);
  await db.delete(events);
  await db.delete(organizations);
  await db.delete(users);
  await addPeople(db, "owner", "staff", "other-owner", person("guest", "Zeritu"));
  const deal = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole pitch" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([
    { userId: "owner", organizationId, role: "owner" },
    { userId: "staff", organizationId, role: "manager" },
    { userId: "other-owner", organizationId: other.id, role: "owner" },
  ]);
  eventId = await addEvent();
});
afterAll(() => close());

describe("adding a booking by hand", () => {
  it("confirms it at once for a guest the partner keeps, and tells nobody", async () => {
    expect(await add({ contact: { ...KEBEDE, notes: "Far pitch" } })).toEqual({ ok: true, name: "Kebede" });
    const [contact] = await db.select().from(organizationContacts);
    expect(contact).toMatchObject({ organizationId, name: "Kebede", phone: "+251911234567", notes: "Far pitch" });
    expect(await rows()).toEqual([expect.objectContaining({ userId: null, contactId: contact.id, spots: 2, status: "confirmed" })]);
    expect(await db.select().from(notifications)).toEqual([]);
  });

  it("can't overfill the event, whoever booked before", async () => {
    await db.update(events).set({ visibility: "public" }).where(eq(events.id, eventId));
    expect(await add({ spots: 3 })).toMatchObject({ ok: true });
    // Counting only bookings with an account would leave 5 spots here instead of 2.
    expect(await reserveSpots(db, { countHold, eventId, user: { id: "guest" }, spots: 3, now: NOW })).toEqual({ ok: false, reason: "not-enough-spots", spotsLeft: 2 });
    expect(await reserveSpots(db, { countHold, eventId, user: { id: "guest" }, spots: 1, now: NOW })).toMatchObject({ ok: true });
    expect(await add({ contact: { ...KEBEDE, name: "Almaz", phone: null }, spots: 2 })).toEqual({ ok: false, reason: "not-enough-spots", spotsLeft: 1 });
    expect(await db.select().from(organizationContacts)).toHaveLength(1);
  });

  it("gives the last spot to one of two people adding at once", async () => {
    const results = await Promise.all([add({ spots: 3 }), add({ spots: 3, actorId: "owner", contact: { ...KEBEDE, phone: null } })]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
  });

  it("knows a guest by their number, and keeps what it knew", async () => {
    await add();
    const later = await addEvent({ title: "Saturday" });
    expect(await add({ eventId: later, contact: { name: "Kebe", phone: KEBEDE.phone, email: "k@example.com", notes: "New note" } })).toEqual({ ok: true, name: "Kebede" });
    expect(await db.select().from(organizationContacts)).toEqual([expect.objectContaining({ name: "Kebede", email: "k@example.com", notes: "New note" })]);
    expect(await add()).toEqual({ ok: false, reason: "already-booked" });
    // Without a number there's no telling who they are, so each is someone new.
    await add({ contact: { ...KEBEDE, phone: null }, spots: 1 });
    expect(await db.select().from(organizationContacts)).toHaveLength(2);
  });

  it("keeps two partners' guests apart", async () => {
    await add();
    const [{ organizationId: other }] = await db.select().from(organizationMembers).where(eq(organizationMembers.userId, "other-owner"));
    const theirs = await addEvent({ organizationId: other, organizerId: "other-owner" });
    expect(await add({ eventId: theirs, actorId: "other-owner", contact: { ...KEBEDE, name: "Mine" } })).toEqual({ ok: true, name: "Mine" });
    expect(await db.select().from(organizationContacts)).toHaveLength(2);
  });

  it("is only for the event's own partner, and never for a regular host", async () => {
    const regular = await addEvent({ organizationId: null, organizerId: "host", visibility: "public" });
    expect(await add({ actorId: "other-owner" })).toEqual({ ok: false, reason: "not-yours" });
    expect(await add({ eventId: regular, actorId: "host" })).toEqual({ ok: false, reason: "not-yours" });
    expect(await add({ eventId: "nope" })).toEqual({ ok: false, reason: "not-yours" });
    expect(await rows()).toEqual([]);
  });

  it("locks the partner before the event, like every other change to an event", async () => {
    queries.length = 0;
    await add();
    const locks = queries.filter((query) => / for (share|update)/i.test(query));
    expect(locks.map((query) => (/where "(\w+)"\."id" =/.exec(query) ?? [])[1])).toEqual(["organizations", "events"]);
  });
});

describe("changing and cancelling one", () => {
  it("changes the spots within the capacity, not counting its own", async () => {
    await add({ spots: 3 });
    const bookingId = await onlyId();
    const change = (spots: number, actorId = "owner") => changeHandBooking(db, { eventId, bookingId, actorId, spots, now: NOW });
    expect(await change(5)).toEqual({ ok: true });
    expect(await change(6)).toEqual({ ok: false, reason: "not-enough-spots", spotsLeft: 5 });
    expect(await change(1, "other-owner")).toEqual({ ok: false, reason: "not-yours" });
    expect((await rows())[0].spots).toBe(5);
  });

  it("frees the spots, and the guest can be booked again", async () => {
    await add({ spots: 5 });
    const bookingId = await onlyId();
    const cancel = () => cancelHandBooking(db, { eventId, bookingId, actorId: "staff", now: NOW });
    expect(await cancel()).toEqual({ ok: true });
    expect(await cancel()).toEqual({ ok: false, reason: "no-booking" });
    expect(await changeHandBooking(db, { eventId, bookingId, actorId: "staff", spots: 1, now: NOW })).toEqual({ ok: false, reason: "no-booking" });
    expect(await add({ spots: 4 })).toMatchObject({ ok: true });
    expect(await rows()).toEqual([expect.objectContaining({ id: bookingId, spots: 4, status: "confirmed", cancelledAt: null })]);
  });

  it("while paused, can't add but can cancel, and keeps an arrived guest's booking", async () => {
    await add();
    const bookingId = await onlyId();
    await db.update(organizations).set({ pausedAt: NOW });
    expect(await add({ contact: { ...KEBEDE, phone: null } })).toEqual({ ok: false, reason: "paused" });
    await db.update(bookings).set({ checkedInAt: NOW });
    expect(await cancelHandBooking(db, { eventId, bookingId, actorId: "staff", now: NOW })).toEqual({ ok: false, reason: "checked-in" });
    await db.update(bookings).set({ checkedInAt: null });
    expect(await cancelHandBooking(db, { eventId, bookingId, actorId: "staff", now: NOW })).toEqual({ ok: true });
  });

  it("leaves guests' own bookings, and other events' ones, alone", async () => {
    const [{ id: bookingId }] = await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "confirmed" }).returning({ id: bookings.id });
    expect(await cancelHandBooking(db, { eventId, bookingId, actorId: "staff", now: NOW })).toEqual({ ok: false, reason: "no-booking" });
    await add();
    const handId = (await rows()).find((row) => row.contactId)?.id ?? "";
    const other = await addEvent();
    expect(await cancelHandBooking(db, { eventId: other, bookingId: handId, actorId: "staff", now: NOW })).toEqual({ ok: false, reason: "no-booking" });
    expect(await cancelHandBooking(db, { eventId, bookingId: "nope", actorId: "staff", now: NOW })).toEqual({ ok: false, reason: "no-booking" });
  });
});

describe("the rest of the workspace", () => {
  beforeEach(async () => {
    await db.insert(bookings).values({ eventId, userId: "guest", spots: 1, status: "confirmed" });
    await add();
  });

  it("lists them by name beside guests with an account", async () => {
    const page = { organizationId, page: 1, now: NOW };
    expect((await listAttendees(db, eventId)).map(({ name, userId, contact }) => [name, userId, contact?.phone])).toEqual([["Kebede", null, KEBEDE.phone], ["Zeritu", "guest", undefined]]);
    expect((await listGuests(db, eventId)).map((guest) => guest.name)).toEqual(["Kebede", "Zeritu"]);
    expect((await listWorkspaceBookings(db, { ...page, view: "upcoming" })).items.map((row) => row.guestName).sort()).toEqual(["Kebede", "Zeritu"]);
    expect((await listWorkspaceEvents(db, { ...page, filter: parseEventsFilter({}) })).items[0].spotsTaken).toBe(3);
    await add({ eventId: await addEvent() });
    expect((await listWorkspaceGuests(db, { ...page, query: "" })).items.map(({ name, events: count, spots }) => [name, count, spots])).toEqual([["Kebede", 2, 4], ["Zeritu", 1, 1]]);
  });

  it("only tells guests Meda can reach about changes, and still protects the hand-booked spots", async () => {
    const hosted = { eventId, hostId: "staff", now: NOW };
    expect(await postHostMessage(db, { ...hosted, body: "Bring a dark shirt" })).toEqual({ ok: true, guestIds: ["guest"] });
    expect(await editHostedEvent(db, { ...hosted, input: { ...game, capacity: 2 } })).toMatchObject({ ok: false, errors: { capacity: expect.any(String) } });
    expect(await editHostedEvent(db, { ...hosted, input: { ...game, venue: "Other pitch" } })).toMatchObject({ ok: true, notifiedGuestIds: ["guest"] });
    expect(await cancelHostedEvent(db, hosted)).toMatchObject({ ok: true, cancelledGuestIds: ["guest"] });
    expect((await rows()).map((row) => row.status)).toEqual(["cancelled", "cancelled"]);
  });
});

it("a booking belongs to an account or a partner's guest, never both or neither", async () => {
  await add();
  const [{ contactId }] = await rows();
  await expect(db.insert(bookings).values({ eventId, userId: "guest", contactId, spots: 1 })).rejects.toThrow();
  await expect(db.insert(bookings).values({ eventId, spots: 1 })).rejects.toThrow();
});
