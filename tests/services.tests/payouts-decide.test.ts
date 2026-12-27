// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { accountBans, bookings, eventReports, events, hostPayoutAccounts, hostPayouts, organizationContacts, organizations, payments } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { decideHeldPayouts } from "@/lib/payouts/decide";
import { eventsAwaitingPayoutDecision, findHostPayout, listPayoutsForReview, reviewPayout, savePayoutAccount } from "@/lib/payouts/queries";

const policy = { delayHours: 72, minCheckInPercent: 30 };
const STARTS = new Date("2026-12-20T04:00:00Z");
const DUE = new Date("2026-12-23T05:30:00Z");
let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "guest-0", "guest-1", "guest-2", "host", "admin", "guest-3", "guest-4", "stranger", "guest-5", "host-2", "guest-6", "host-3", "guest-7", "guest-8", "guest-9", "fake-host");
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  await db.delete(hostPayouts);
  await db.delete(hostPayoutAccounts);
  await db.delete(payments);
  await db.delete(bookings);
  await db.delete(accountBans);
  await db.delete(eventReports);
  await db.delete(events);
});

/** A paid event with `spots` paid guests, `checkedIn` of them scanned, and Meda holding the money. */
async function paidEvent({ spots = 4, checkedIn = 4, host = "host", split = false }: { spots?: number; checkedIn?: number; host?: string; split?: boolean } = {}): Promise<string> {
  const [{ id: eventId }] = await db
    .insert(events)
    .values({ title: "Sunday run club", kind: "Run club", venue: "Meskel Square", area: "Kirkos", latitude: 9.01, longitude: 38.76, startsAt: STARTS, durationMinutes: 90, priceSantim: 10000, capacity: 20, organizerId: host })
    .returning({ id: events.id });
  for (let i = 0; i < spots; i += 1) {
    const [booking] = await db
      .insert(bookings)
      .values({ eventId, userId: `guest-${i}`, spots: 1, status: "confirmed", checkedInAt: i < checkedIn ? STARTS : null })
      .returning({ id: bookings.id });
    await db.insert(payments).values({ txRef: `meda-${eventId}-${i}`, bookingId: booking.id, eventId, amountSantim: 10000, spots: 1, status: "paid", medaFeeSantim: 500, payoutSubaccountId: split ? "sub-1" : null });
  }
  return eventId;
}

describe("decideHeldPayouts", () => {
  it("leaves events alone until the wait is over, then makes the payout due once", async () => {
    const eventId = await paidEvent();
    expect(await decideHeldPayouts(db, { now: new Date(DUE.getTime() - 1000), policy })).toEqual({ due: 0, review: 0, cancelled: 0 });
    expect(await findHostPayout(db, eventId)).toBeNull();

    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 1, review: 0, cancelled: 0 });
    expect(await findHostPayout(db, eventId)).toMatchObject({ hostId: "host", amountSantim: 38000, feeSantim: 2000, status: "due", dueAt: DUE, reviewReason: null });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 0, cancelled: 0 });
  });

  it("still records the payout when the host deleted their account, without them", async () => {
    const eventId = await paidEvent({ host: "deleted-host" });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 1, review: 0, cancelled: 0 });
    expect(await findHostPayout(db, eventId)).toMatchObject({ hostId: null, amountSantim: 38000 });
  });

  it("holds the payout for an admin when almost nobody was checked in, or the host is banned", async () => {
    const quiet = await paidEvent({ spots: 10, checkedIn: 2 });
    const banned = await paidEvent({ host: "fake-host" });
    await db.insert(accountBans).values({ userId: "fake-host", reason: "Fake events", bannedBy: "admin", bannedAt: STARTS });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 2, cancelled: 0 });
    expect(await findHostPayout(db, quiet)).toMatchObject({ status: "review", reviewReason: "few-check-ins" });
    expect(await findHostPayout(db, banned)).toMatchObject({ status: "review", reviewReason: "host-banned" });
    expect((await listPayoutsForReview(db)).map((row) => row.eventTitle)).toEqual(["Sunday run club", "Sunday run club"]);
  });

  it("sends the payout to an admin when a guest who booked reported the event before it fell due (buyer guarantee, issue #87)", async () => {
    const reported = await paidEvent();
    const dismissed = await paidEvent({ host: "host-2" });
    const byStranger = await paidEvent({ host: "host-3" });
    await db.insert(eventReports).values([
      { eventId: reported, reporterId: "guest-0", reason: "host-no-show", reporterBooked: true },
      { eventId: dismissed, reporterId: "guest-0", reason: "host-no-show", reporterBooked: true, dismissedAt: STARTS, dismissedBy: "admin" },
      { eventId: byStranger, reporterId: "stranger", reason: "fake", reporterBooked: false },
    ]);
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 2, review: 1, cancelled: 0 });
    expect(await findHostPayout(db, reported)).toMatchObject({ status: "review", reviewReason: "reported" });
    expect(await findHostPayout(db, dismissed)).toMatchObject({ status: "due" });
    expect(await findHostPayout(db, byStranger)).toMatchObject({ status: "due" });
  });

  it("still sends a payout to review when a no-show guest deleted their account", async () => {
    const eventId = await paidEvent({ spots: 4, checkedIn: 1 });
    // Account deletion drops the booking but keeps the payment (lib/account/queries.ts).
    await db.delete(bookings).where(eq(bookings.userId, "guest-3"));
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 1, cancelled: 0 });
    expect(await findHostPayout(db, eventId)).toMatchObject({ status: "review", reviewReason: "few-check-ins" });
    expect(await listPayoutsForReview(db)).toMatchObject([{ paidSpots: 4, checkedInSpots: 1 }]);
  });

  it("doesn't count guests a partner added by hand as proof the paid ones came (MED-34)", async () => {
    const eventId = await paidEvent({ spots: 4, checkedIn: 1 });
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Pitch", dealAmountSantim: 1, dealPeriod: "month" }).returning({ id: organizations.id });
    const [{ id: contactId }] = await db.insert(organizationContacts).values({ organizationId, name: "Walk-in" }).returning({ id: organizationContacts.id });
    await db.insert(bookings).values({ eventId, contactId, spots: 10, status: "confirmed", checkedInAt: STARTS });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 1, cancelled: 0 });
    expect(await listPayoutsForReview(db)).toMatchObject([{ paidSpots: 4, checkedInSpots: 1 }]);
  });

  it("never pays for a cancelled event, even one cancelled after the payout fell due", async () => {
    const early = await paidEvent();
    await db.update(events).set({ cancelledAt: STARTS });
    expect(await decideHeldPayouts(db, { now: STARTS, policy })).toEqual({ due: 0, review: 0, cancelled: 1 });
    expect(await findHostPayout(db, early)).toMatchObject({ status: "cancelled" });

    const late = await paidEvent();
    await decideHeldPayouts(db, { now: DUE, policy });
    expect(await findHostPayout(db, late)).toMatchObject({ status: "due" });
    await db.update(events).set({ cancelledAt: DUE });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 0, cancelled: 1 });
    expect(await findHostPayout(db, late)).toMatchObject({ status: "cancelled" });
  });

  it("records an event whose takings pass 2^31 santim", async () => {
    const eventId = await paidEvent({ spots: 2 });
    await db.update(payments).set({ amountSantim: 2_000_000_000, medaFeeSantim: 100_000_000 });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 1, review: 0, cancelled: 0 });
    expect(await findHostPayout(db, eventId)).toMatchObject({ amountSantim: 3_800_000_000, feeSantim: 200_000_000 });
  });

  it("doesn't let events whose fee took everything crowd later payouts out of a batch", async () => {
    const allFee = await paidEvent();
    await db.update(payments).set({ medaFeeSantim: 10000 }).where(eq(payments.eventId, allFee));
    const later = await paidEvent();
    await db.update(events).set({ startsAt: new Date(STARTS.getTime() + 60_000) }).where(eq(events.id, later));
    expect(await eventsAwaitingPayoutDecision(db, { now: new Date(DUE.getTime() + 60_000), delayHours: 72, limit: 1 })).toEqual([later]);
  });

  it("skips events whose money went straight to the host through a split payment", async () => {
    const eventId = await paidEvent({ split: true });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 0, cancelled: 0 });
    expect(await findHostPayout(db, eventId)).toBeNull();
  });
});

describe("after a host changes their bank account (MED-45)", () => {
  const HOUR = 60 * 60 * 1000;
  const account = { userId: "host", chapaSubaccountId: "sub-1", bankCode: "128", bankName: "CBE", accountName: "Host", accountLast4: "6789" };
  const later = (hours: number) => new Date(DUE.getTime() + hours * HOUR);

  it("waits 72 hours before deciding a payout, but not after a first account", async () => {
    await savePayoutAccount(db, { ...account, now: later(-1) });
    const first = await paidEvent();
    expect(await eventsAwaitingPayoutDecision(db, { now: DUE, delayHours: 72, limit: 5 })).toEqual([first]);

    await savePayoutAccount(db, { ...account, chapaSubaccountId: "sub-2", now: later(-1) });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 0, cancelled: 0 });
    expect(await decideHeldPayouts(db, { now: new Date(later(71).getTime() - 1000), policy })).toEqual({ due: 0, review: 0, cancelled: 0 });
    expect(await decideHeldPayouts(db, { now: later(71), policy })).toEqual({ due: 1, review: 0, cancelled: 0 });
    expect(await findHostPayout(db, first)).toMatchObject({ status: "due", dueAt: later(71) });
  });

  it("still sends a cancelled event's money to refunds at once", async () => {
    await savePayoutAccount(db, { ...account, now: STARTS });
    await savePayoutAccount(db, { ...account, now: DUE });
    await paidEvent();
    await db.update(events).set({ cancelledAt: DUE });
    expect(await decideHeldPayouts(db, { now: DUE, policy })).toEqual({ due: 0, review: 0, cancelled: 1 });
  });

  it("pushes back the host's payouts not yet sent, and nobody else's or a paid one", async () => {
    await savePayoutAccount(db, { ...account, now: STARTS });
    const mine = await paidEvent();
    const paid = await paidEvent();
    const theirs = await paidEvent({ host: "host-2" });
    await decideHeldPayouts(db, { now: DUE, policy });
    await db.update(hostPayouts).set({ status: "paid", paidAt: DUE }).where(eq(hostPayouts.eventId, paid));

    expect(await savePayoutAccount(db, { ...account, chapaSubaccountId: "sub-2", now: later(1) })).toEqual({ replaced: true });
    expect(await findHostPayout(db, mine)).toMatchObject({ status: "due", dueAt: later(73) });
    expect(await findHostPayout(db, paid)).toMatchObject({ dueAt: DUE });
    expect(await findHostPayout(db, theirs)).toMatchObject({ dueAt: DUE });
  });
});

describe("reviewPayout", () => {
  it("releases or stops only a payout still under review", async () => {
    const eventId = await paidEvent({ spots: 10, checkedIn: 0 });
    await decideHeldPayouts(db, { now: DUE, policy });
    const payout = await findHostPayout(db, eventId);
    expect(await reviewPayout(db, { payoutId: payout!.id, adminId: "admin", release: true, now: DUE })).toMatchObject({
      payout: { status: "due", reviewedBy: "admin", reviewedAt: DUE },
      refundsOwed: 0,
    });
    expect(await reviewPayout(db, { payoutId: payout!.id, adminId: "admin", release: false, now: DUE })).toBeNull();
    expect(await reviewPayout(db, { payoutId: "nonsense", adminId: "admin", release: true, now: DUE })).toBeNull();
    const statuses = await db.select({ status: payments.status }).from(payments).where(eq(payments.eventId, eventId));
    expect(statuses.every((row) => row.status === "paid")).toBe(true);
  });

  it("owes every guest's payment back when an admin stops the payout, even though the event is over", async () => {
    const stopped = await paidEvent({ spots: 3, checkedIn: 0 });
    const other = await paidEvent({ spots: 2, checkedIn: 2 });
    await decideHeldPayouts(db, { now: DUE, policy });
    const payout = await findHostPayout(db, stopped);

    expect(await reviewPayout(db, { payoutId: payout!.id, adminId: "admin", release: false, now: DUE })).toMatchObject({ payout: { status: "cancelled" }, refundsOwed: 3 });

    const owed = await db.select({ status: payments.status }).from(payments).where(eq(payments.eventId, stopped));
    expect(owed.map((row) => row.status)).toEqual(["refund_due", "refund_due", "refund_due"]);
    const untouched = await db.select({ status: payments.status }).from(payments).where(eq(payments.eventId, other));
    expect(untouched.map((row) => row.status)).toEqual(["paid", "paid"]);
  });
});
