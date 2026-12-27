// @vitest-environment node
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, directPayments, events, organizationContacts, organizationMembers, organizations, organizationSpaces, payments } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { bookingIncomeSantim } from "@/lib/money/queries";
import { monthPeriod } from "@/lib/money/rules";
import { listFirstVisits, listReportBookings, listReportEvents, listReportPayments } from "@/lib/partner-reports/queries";

const NOW = new Date("2026-12-24T12:00:00Z");
const period = monthPeriod("2026-12");

let db: Database;
let close: () => Promise<void>;
let organizationId: string;
let near: string;
let kebede: string;

/** One partner's November and December, and a neighbour whose numbers must never show up. */
beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "owner", "other", "sara", "abel");
  const deal = { dealAmountSantim: 1, dealPeriod: "month" } as const;
  const [bole, other] = await db.insert(organizations).values([{ ...deal, name: "Bole" }, { ...deal, name: "Other" }]).returning({ id: organizations.id });
  organizationId = bole.id;
  await db.insert(organizationMembers).values([{ userId: "owner", organizationId, role: "owner" }, { userId: "other", organizationId: other.id, role: "owner" }]);
  [{ id: near }] = await db.insert(organizationSpaces).values({ organizationId, name: "Near" }).returning({ id: organizationSpaces.id });
  [{ id: kebede }] = await db.insert(organizationContacts).values({ organizationId, name: "Kebede", phone: "+251911234567" }).returning({ id: organizationContacts.id });
  const game = { title: "Game", kind: "5-a-side" as const, venue: "Bole", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 60, priceSantim: 10_000, capacity: 10, organizerId: "owner", organizationId, visibility: "link" as const, payment: "direct" as const };
  const [november, direct, online, off, late, theirs] = await db
    .insert(events)
    .values([
      { ...game, startsAt: new Date("2026-11-20T15:00:00Z") },
      { ...game, startsAt: new Date("2026-12-10T15:00:00Z"), spaceId: near },
      { ...game, startsAt: new Date("2026-12-11T15:00:00Z"), payment: "online" },
      { ...game, startsAt: new Date("2026-12-12T15:00:00Z"), cancelledAt: NOW },
      { ...game, startsAt: new Date("2026-11-30T20:30:00Z") },
      { ...game, startsAt: new Date("2026-12-10T15:00:00Z"), organizationId: other.id, organizerId: "other" },
    ])
    .returning({ id: events.id });
  const confirmed = { spots: 1, status: "confirmed" as const };
  const [, paidInPart, paidOnline] = await db
    .insert(bookings)
    .values([
      { ...confirmed, eventId: november.id, contactId: kebede },
      { ...confirmed, eventId: direct.id, contactId: kebede, spots: 2 },
      { ...confirmed, eventId: online.id, userId: "sara" },
      { ...confirmed, eventId: off.id, userId: "sara" },
      { ...confirmed, eventId: online.id, contactId: kebede },
      { eventId: direct.id, userId: "sara", spots: 1, status: "cancelled" },
      { eventId: online.id, userId: "abel", spots: 1, status: "pending", holdExpiresAt: new Date(NOW.getTime() + 60_000) },
      { ...confirmed, eventId: theirs.id, userId: "abel" },
      { ...confirmed, eventId: late.id, userId: "abel" },
    ])
    .returning({ id: bookings.id });
  await db.insert(directPayments).values([
    { eventId: direct.id, bookingId: paidInPart.id, amountSantim: 5_000, method: "cash", createdAt: NOW },
    { eventId: direct.id, bookingId: paidInPart.id, amountSantim: 9_000, method: "cash", createdAt: NOW, undoneAt: NOW },
    { eventId: theirs.id, amountSantim: 7_000, method: "cash", createdAt: NOW },
  ]);
  await db.insert(payments).values({ eventId: online.id, bookingId: paidOnline.id, amountSantim: 10_000, medaFeeSantim: 500, spots: 1, status: "paid", verifiedAt: NOW, txRef: "a" });
});
afterAll(() => close());

it("reads the partner's bookings of the period, with what each cost and still owes", async () => {
  const all = await listReportBookings(db, { organizationId, period, spaceId: null, now: NOW });
  expect(all).toHaveLength(5);
  expect(all.map(({ startsAt }) => startsAt.getUTCDate())).toEqual([10, 10, 11, 11, 12]);
  expect(all.filter(({ isOn }) => isOn).sort((a, b) => b.priceSantim - a.priceSantim || a.owedSantim - b.owedSantim)).toEqual([
    expect.objectContaining({ guestId: kebede, guestName: "Kebede", phone: "+251911234567", spaceName: "Near", priceSantim: 20_000, paidSantim: 5_000, owedSantim: 15_000 }),
    // Paid through Meda, so nothing is owed to the partner.
    expect.objectContaining({ guestId: "sara", paidSantim: 10_000, owedSantim: 0 }),
    expect.objectContaining({ guestId: kebede, priceSantim: 10_000, owedSantim: 10_000 }),
  ]);
  // Cancelled by the guest, or with the whole event.
  expect(all.filter(({ isOn }) => !isOn)).toEqual([expect.objectContaining({ guestId: "sara", owedSantim: 0 }), expect.objectContaining({ guestId: "sara", owedSantim: 0 })]);
  expect(await listReportBookings(db, { organizationId, period, spaceId: near, now: NOW })).toHaveLength(2);
});

it("knows when each guest first came", async () => {
  expect(await listFirstVisits(db, { organizationId, period })).toEqual(new Map([[kebede, new Date("2026-11-20T15:00:00Z")], ["sara", new Date("2026-12-11T15:00:00Z")]]));
});

it("reads every event that took place in it, also one that ran past midnight into it", async () => {
  const played = await listReportEvents(db, { organizationId, period, spaceId: null });
  expect(played.map(({ startsAt }) => startsAt.toISOString()).sort()).toEqual(["2026-11-30T20:30:00.000Z", "2026-12-10T15:00:00.000Z", "2026-12-11T15:00:00.000Z"]);
  expect(await listReportEvents(db, { organizationId, period, spaceId: near })).toHaveLength(1);
});

it("lists the same payments the total counts", async () => {
  for (const spaceId of [null, near]) {
    const list = await listReportPayments(db, { organizationId, period, spaceId });
    expect(list.reduce((sum, { amountSantim, feeSantim }) => sum + amountSantim - feeSantim, 0)).toBe(await bookingIncomeSantim(db, { organizationId, period, spaceId }));
  }
  expect(await listReportPayments(db, { organizationId, period, spaceId: null })).toEqual(
    expect.arrayContaining([expect.objectContaining({ guestName: "Kebede", method: "cash", amountSantim: 5_000 }), expect.objectContaining({ method: "online", feeSantim: 500, playedAt: new Date("2026-12-11T15:00:00Z") })]),
  );
});
