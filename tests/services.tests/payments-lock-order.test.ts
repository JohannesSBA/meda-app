// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { deleteAccountData } from "@/lib/account/queries";
import type { Database } from "@/lib/db/client";
import { bookings, events, groupMembers, groups, hostPayouts, payments } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { PaymentGateway } from "@/lib/payments/chapa";
import { confirmPayment } from "@/lib/payments/checkout";
import { reviewPayout } from "@/lib/payouts/queries";

/**
 * Every path that locks both an event and a payment must lock the event first, or two of them
 * can deadlock (Codex on PR 115: confirming a payment locked the payment, then the event, while
 * account deletion locks the event, then updates the payment). PGlite runs one transaction at a
 * time, so these tests check the order of the locking statements instead of racing them.
 */
const NOW = new Date("2026-12-19T12:00:00Z");
const GUEST = "user-lock-order";
const TX_1 = `meda-${"1".repeat(32)}`;
const TX_2 = `meda-${"2".repeat(32)}`;

let db: Database;
let close: () => Promise<void>;
const queries: string[] = [];

/** Which table each locking or writing statement touched, in order, ignoring reads without a lock. */
function lockSequence(): string[] {
  return queries
    .map((query): string | null => {
      const lower = query.toLowerCase().replaceAll("\n", " ");
      const locks = lower.includes("for update") || lower.startsWith("update") || lower.startsWith("with ");
      if (!locks) return null;
      if (/^update "payments"|from "payments".*for update/.test(lower)) return "payments";
      if (/from "events".*for update/.test(lower)) return "events";
      if (/from "groups".*for update/.test(lower)) return "groups";
      if (lower.startsWith('update "host_payouts"')) return "host_payouts";
      if (lower.startsWith("with ") && lower.includes('update "payments"')) return "payments";
      return null;
    })
    .filter((table): table is string => table !== null);
}

beforeAll(async () => {
  ({ db, close } = await createTestDb({ enableChapa: true, onQuery: (query) => queries.push(query) }));
});
afterAll(async () => {
  await close();
});

async function seedHeldBooking(txRef: string) {
  const [{ id: eventId }] = await db
    .insert(events)
    .values({ title: "Concert", kind: "Concert", venue: "Hall", area: "Bole", latitude: 8.99, longitude: 38.78, startsAt: new Date("2026-12-25T18:00:00Z"), durationMinutes: 90, priceSantim: 50000, capacity: 10, organizerId: "user-host" })
    .returning({ id: events.id });
  const [{ id: bookingId }] = await db
    .insert(bookings)
    .values({ eventId, userId: GUEST, spots: 1, status: "pending", holdExpiresAt: new Date(NOW.getTime() + 600_000) })
    .returning({ id: bookings.id });
  await db.insert(payments).values({ txRef, bookingId, eventId, userId: GUEST, amountSantim: 50000, spots: 1 });
}

describe("event before payment", () => {
  beforeEach(async () => {
    await db.delete(hostPayouts);
    await db.delete(payments);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(groups);
    await addPeople(db, GUEST, "user-host", "admin");
    queries.length = 0;
  });

  it("confirming a paid payment locks its event before the payment", async () => {
    await seedHeldBooking(TX_1);
    const gateway: PaymentGateway = {
      startCheckout: vi.fn(),
      verify: vi.fn(async (txRef: string) => ({ status: "success" as const, txRef, amountSantim: 50000, currency: "ETB", reference: "AP1" })),
    };
    queries.length = 0;
    expect((await confirmPayment(db, gateway, { txRef: TX_1, now: NOW })).outcome).toBe("paid");
    expect(lockSequence().slice(0, 2)).toEqual(["events", "payments"]);
  });

  it("reviewing a payout locks its event before the payout row", async () => {
    // Codex on PR 115: account deletion locks a host's group events, then updates their payouts.
    await seedHeldBooking(TX_1);
    const [{ id: eventId }] = await db.select({ id: events.id }).from(events);
    const [{ id: payoutId }] = await db
      .insert(hostPayouts)
      .values({ eventId, hostId: "user-host", amountSantim: 47500, feeSantim: 2500, status: "review", reviewReason: "few-check-ins", dueAt: NOW })
      .returning({ id: hostPayouts.id });
    queries.length = 0;
    expect(await reviewPayout(db, { payoutId, adminId: "admin", release: false, now: NOW })).toMatchObject({ payout: { status: "cancelled" } });
    expect(lockSequence().slice(0, 2)).toEqual(["events", "host_payouts"]);
  });

  it("deleting an account locks its groups' events with its booked events, in one ordered statement", async () => {
    // Codex on PR 115: deleting a group left empty updates its events (group_id set null). Locking
    // those later, after the booked events, could deadlock with another deletion.
    const [{ id: groupId }] = await db.insert(groups).values({ name: "Walkers", kind: "club", area: "Bole", inviteCode: "d".repeat(32), createdBy: GUEST }).returning({ id: groups.id });
    await db.insert(groupMembers).values({ groupId, userId: GUEST, role: "organizer" });
    const event = { kind: "Walk", venue: "Park", area: "Bole", latitude: 8.99, longitude: 38.78, durationMinutes: 60, priceSantim: 0, capacity: 10, organizerId: "user-host" };
    const [{ id: groupEvent }] = await db.insert(events).values({ ...event, title: "Group walk", startsAt: new Date("2026-12-10T06:00:00Z"), groupId }).returning({ id: events.id });
    const [{ id: bookedEvent }] = await db.insert(events).values({ ...event, title: "Other walk", startsAt: new Date("2026-12-26T06:00:00Z") }).returning({ id: events.id });
    await db.insert(bookings).values({ eventId: bookedEvent, userId: GUEST, spots: 1 });
    queries.length = 0;
    await deleteAccountData(db, { userId: GUEST, now: NOW });
    expect(lockSequence().filter((table) => table === "events")).toEqual(["events"]);
    const eventLock = queries.find((query) => /from "events".*for update/.test(query.replaceAll("\n", " "))) ?? "";
    expect(eventLock).toMatch(/order by "events"\."id"/i);
    expect(eventLock).toContain('"group_id" in');
    expect(await db.select({ id: events.id, groupId: events.groupId }).from(events).where(eq(events.id, groupEvent))).toEqual([{ id: groupEvent, groupId: null }]);
  });

  it("deleting an account locks its groups, then its events, before touching its payments", async () => {
    // Codex on PR 115: deleting a group locks it, then updates its events (group_id set null), so
    // account deletion must lock the person's groups before the events of their bookings.
    await seedHeldBooking(TX_2);
    const [{ id: groupId }] = await db.insert(groups).values({ name: "Runners", kind: "club", area: "Bole", inviteCode: "c".repeat(32), createdBy: GUEST }).returning({ id: groups.id });
    await db.insert(groupMembers).values({ groupId, userId: GUEST, role: "organizer" });
    await db.update(events).set({ groupId });
    queries.length = 0;
    await deleteAccountData(db, { userId: GUEST, now: NOW });
    const sequence = lockSequence();
    expect(sequence.slice(0, 2)).toEqual(["groups", "events"]);
    expect(sequence).toContain("payments");
  });
});
