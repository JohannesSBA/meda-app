// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, organizations, payments, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople, person } from "@/tests/support/test-people";
import { findWorkspaceGuest, listGuestBookings, listWorkspaceGuests } from "@/lib/organizations/guest-queries";

const NOW = new Date("2026-12-22T12:00:00Z");
const DEAL = { dealAmountSantim: 500_000, dealPeriod: "month" } as const;
const game = { kind: "5-a-side", venue: "Bole pitch", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 60, priceSantim: 10_000, capacity: 10, organizerId: "owner" } as const;
const at = (time: string) => new Date(`2026-12-${time}:00Z`);

let db: Database;
let close: () => Promise<void>;
let organizationId = "";
let otherId = "";
let kebede = "";
let erased = "";

const list = async (query = "", page = 1) => (await listWorkspaceGuests(db, { organizationId, query, page, now: NOW })).items;
const names = async (query: string) => (await list(query)).map((guest) => guest.name);
const history = async (guestId: string, partner = organizationId) => (await listGuestBookings(db, { organizationId: partner, guestId, page: 1, now: NOW })).items;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  const [bole, other] = await db.insert(organizations).values([{ ...DEAL, name: "Bole pitch" }, { ...DEAL, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  otherId = other.id;
  const event = (title: string, startsAt: Date, extra: Partial<NewEventRow> = {}): NewEventRow => ({ ...game, title, startsAt, organizationId, ...extra });
  const saved = await db
    .insert(events)
    .values([
      event("Checked", at("10T09:00")),
      event("Unchecked", at("12T09:00")),
      event("Running", at("22T11:30")),
      event("Direct", at("24T09:00"), { payment: "direct" }),
      event("Elsewhere", at("11T09:00"), { organizationId: other.id }),
    ])
    .returning({ id: events.id, title: events.title });
  const ids = Object.fromEntries(saved.map((row) => [row.title, row.id]));
  const contacts = await db
    .insert(organizationContacts)
    .values([
      { organizationId, name: "Kebede Worku", phone: "+251911234567", notes: "Far pitch" },
      { organizationId, name: null },
      { organizationId: other.id, name: "Kebede Elsewhere", phone: "+251911234567" },
    ])
    .returning({ id: organizationContacts.id });
  [kebede, erased] = contacts.map((contact) => contact.id);
  await addPeople(db, "owner", person("tirunesh", "Tirunesh"), person("abebe", "abebe 100%"), "never-paid");
  const confirmed = { spots: 1, status: "confirmed" } as const;
  const rows = await db
    .insert(bookings)
    .values([
      { ...confirmed, eventId: ids.Checked, userId: "tirunesh", spots: 2, checkedInAt: at("10T09:00") },
      { ...confirmed, eventId: ids.Direct, userId: "tirunesh" },
      { ...confirmed, eventId: ids.Checked, contactId: kebede },
      { ...confirmed, eventId: ids.Unchecked, contactId: kebede },
      { ...confirmed, eventId: ids.Running, contactId: kebede },
      { ...confirmed, eventId: ids.Direct, contactId: kebede, spots: 3, status: "cancelled", cancelledAt: NOW },
      { ...confirmed, eventId: ids.Checked, contactId: erased },
      { ...confirmed, eventId: ids.Direct, userId: "abebe", status: "cancelled", cancelledAt: NOW },
      { ...confirmed, eventId: ids.Direct, userId: "never-paid", status: "pending", holdExpiresAt: new Date(NOW.getTime() - 1) },
      { ...confirmed, eventId: ids.Unchecked, userId: "never-paid", status: "cancelled", holdExpiresAt: at("11T09:00"), cancelledAt: at("11T09:00") },
      { ...confirmed, eventId: ids.Elsewhere, userId: "tirunesh", spots: 5, checkedInAt: at("11T09:00") },
      { ...confirmed, eventId: ids.Elsewhere, contactId: contacts[2].id },
    ])
    .returning({ id: bookings.id, eventId: bookings.eventId, userId: bookings.userId, contactId: bookings.contactId });
  const booking = (title: string, who: string) => rows.find((row) => row.eventId === ids[title] && (row.userId ?? row.contactId) === who)!.id;
  const online = { bookingId: booking("Checked", "tirunesh"), eventId: ids.Checked, userId: "tirunesh", amountSantim: 20_000, spots: 2 };
  await db.insert(payments).values([
    { ...online, txRef: "paid", status: "paid" },
    { ...online, txRef: "refunded", status: "refunded" },
    { ...online, txRef: "failed", status: "failed" },
  ]);
  const direct = { eventId: ids.Direct, recordedBy: "owner" };
  await db.insert(directPayments).values([
    { ...direct, bookingId: booking("Direct", "tirunesh"), amountSantim: 5_000, method: "cash" },
    // Cancelled after paying, and an earlier entry undone: the partner still has 300 birr.
    { ...direct, bookingId: booking("Direct", kebede), amountSantim: 30_000, method: "mobile_money" },
    { ...direct, bookingId: booking("Direct", kebede), amountSantim: 9_000, method: "cash", undoneAt: NOW, undoneBy: "owner" },
  ]);
});
afterAll(() => close());

describe("the guest list", () => {
  it("counts visits, no-shows and money for everyone who booked, and nobody whose hold just ran out", async () => {
    expect(await list()).toEqual([
      { id: "abebe", contactId: null, name: "abebe 100%", phone: null, events: 0, spots: 0, arrived: 0, noShows: 0, paidSantim: 0, lastEventAt: at("24T09:00") },
      // No-show at "Checked" only: nobody was checked in at "Unchecked", and "Running" isn't over.
      { id: kebede, contactId: kebede, name: "Kebede Worku", phone: "+251911234567", events: 3, spots: 3, arrived: 0, noShows: 1, paidSantim: 30_000, lastEventAt: at("24T09:00") },
      { id: "tirunesh", contactId: null, name: "Tirunesh", phone: null, events: 2, spots: 3, arrived: 1, noShows: 0, paidSantim: 25_000, lastEventAt: at("24T09:00") },
      { id: erased, contactId: erased, name: null, phone: null, events: 1, spots: 1, arrived: 0, noShows: 1, paidSantim: 0, lastEventAt: at("10T09:00") },
    ]);
  });

  it("is searched by every word of a name, in any order", async () => {
    expect(await names("WORKU keb")).toEqual(["Kebede Worku"]);
    expect(await names("kebede tirunesh")).toEqual([]);
    expect(await names("100%")).toEqual(["abebe 100%"]);
    expect(await names("_")).toEqual([]);
  });

  it("is searched by part of a phone number, however it's written", async () => {
    for (const query of ["0911 23", "+251911234567", "234 567"]) expect(await names(query), query).toEqual(["Kebede Worku"]);
    expect(await names("0922")).toEqual([]);
  });
});

describe("one guest", () => {
  it("has what the partner saved, unless they have their own account", async () => {
    const find = (guestId: string) => findWorkspaceGuest(db, { organizationId, guestId, now: NOW });
    expect(await find(kebede)).toMatchObject({ name: "Kebede Worku", events: 3, contact: { id: kebede, phone: "+251911234567", email: null, notes: "Far pitch" } });
    expect(await find("tirunesh")).toMatchObject({ name: "Tirunesh", contact: null });
    expect(await find("never-paid")).toBeNull();
    expect(await find("nobody")).toBeNull();
  });

  it("isn't found by another partner", async () => {
    expect(await findWorkspaceGuest(db, { organizationId: otherId, guestId: kebede, now: NOW })).toBeNull();
    expect(await history(kebede, otherId)).toEqual([]);
  });

  it("shows every event they booked and what they paid, latest first", async () => {
    expect((await history(kebede)).map((row) => [row.event.title, row.status, row.noShow, row.paidSantim, row.recorded[0]?.method ?? null])).toEqual([
      ["Direct", "cancelled", false, 30_000, "mobile_money"],
      ["Running", "confirmed", false, 0, null],
      ["Unchecked", "confirmed", false, 0, null],
      ["Checked", "confirmed", true, 0, null],
    ]);
    expect((await history("tirunesh")).map((row) => [row.event.title, row.paidSantim, row.recorded[0]?.method ?? null, row.checkedInAt !== null])).toEqual([
      ["Direct", 5_000, "cash", false],
      ["Checked", 20_000, null, true],
    ]);
  });
});
