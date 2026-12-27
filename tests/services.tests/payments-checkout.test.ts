// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { reserveSpots } from "@/lib/bookings/reserve";
import type { Database } from "@/lib/db/client";
import { accountBans, featureFlags, bookings, events, hostPayoutAccounts, notifications, payments, users, type NewEventRow } from "@/lib/db/schema";
import { countHold } from "@/tests/support/test-limits";
import { savePayoutAccount } from "@/lib/payouts/queries";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { PaymentGateway } from "@/lib/payments/chapa";
import { cancelHostedEvent } from "@/lib/events/manage";
import { confirmPayment, startCheckout } from "@/lib/payments/checkout";
import type { VerifiedTransaction } from "@/lib/payments/rules";

const now = new Date("2026-12-18T10:00:00Z");
const later = new Date(now.getTime() + 60_000);
const game: NewEventRow = {
  title: "Saturday 5-a-side",
  kind: "5-a-side",
  venue: "Bole community pitch",
  area: "Bole",
  latitude: 8.9935,
  longitude: 38.7861,
  startsAt: new Date("2026-12-19T13:00:00Z"),
  durationMinutes: 90,
  priceSantim: 15000,
  capacity: 3,
  organizerId: "host",
};
const payer = { id: "guest", name: "Tirunesh Dibaba", email: "t@example.com" };
const urls = (txRef: string) => ({ returnUrl: `https://meda.et/payments/return?tx_ref=${txRef}`, callbackUrl: "https://meda.et/cb" });

function fakeGateway(verdict: Partial<VerifiedTransaction> = {}) {
  const gateway = {
    startCheckout: vi.fn<PaymentGateway["startCheckout"]>(async ({ txRef }) => ({ checkoutUrl: `https://checkout.test/${txRef}` })),
    verify: vi.fn<PaymentGateway["verify"]>(async (txRef) => ({
      status: "success",
      txRef,
      amountSantim: 30000,
      currency: "ETB",
      reference: "APref",
      ...verdict,
    })),
  };
  return gateway;
}

describe("startCheckout and confirmPayment", () => {
  let db: Database;
  let close: () => Promise<void>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb({ enableChapa: true, openPublicSide: true }));
  });
  beforeEach(async () => {
    await db.update(featureFlags).set({ enabled: true }).where(eq(featureFlags.key, "chapa_payments"));
    await db.delete(payments);
    await db.delete(accountBans);
    await db.delete(notifications);
    await db.delete(bookings);
    await db.delete(events);
    await db.delete(users);
    await addPeople(db, "guest", "host", "other");
  });
  afterAll(async () => {
    await close();
  });

  async function heldBooking(spots = 2): Promise<string> {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    const result = await reserveSpots(db, { countHold, eventId: id, user: payer, spots, now });
    expect(result).toMatchObject({ ok: true, status: "pending" });
    return id;
  }

  it("stores the payment before starting Chapa's checkout, for the booking's total", async () => {
    const eventId = await heldBooking();
    const gateway = fakeGateway();

    const result = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });

    expect(result).toMatchObject({ ok: true, checkoutUrl: expect.stringMatching(/^https:\/\/checkout\.test\/meda-/) });
    const [payment] = await db.select().from(payments);
    expect(payment).toMatchObject({ amountSantim: 30000, status: "initialized", userId: "guest", eventId, checkoutUrl: result.ok ? result.checkoutUrl : "" });
    expect(gateway.startCheckout).toHaveBeenCalledWith(
      expect.objectContaining({ txRef: payment.txRef, amountSantim: 30000, firstName: "Tirunesh", lastName: "Dibaba", description: "2 spots Saturday 5-a-side" }),
    );
  });

  it("splits the checkout only to an approved host's subaccount, and records Meda's fee either way", async () => {
    const eventId = await heldBooking();
    const gateway = fakeGateway();
    await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    expect(gateway.startCheckout.mock.calls[0][0]).not.toHaveProperty("split");
    expect((await db.select().from(payments))[0]).toMatchObject({ payoutSubaccountId: null, medaFeeSantim: 1500 });

    await db.delete(payments);
    await db.delete(bookings);
    await db.delete(events);
    await savePayoutAccount(db, { userId: "host", chapaSubaccountId: "sub-host", bankCode: "128", bankName: "CBE", accountName: "Host", accountLast4: "6789", now });
    // Not approved yet: the money stays with Meda.
    const heldEventId = await heldBooking();
    const holding = fakeGateway();
    await startCheckout(db, holding, { payer, eventId: heldEventId, now, urls, feeBasisPoints: 500 });
    expect(holding.startCheckout.mock.calls[0][0]).not.toHaveProperty("split");
    expect((await db.select().from(payments))[0]).toMatchObject({ payoutSubaccountId: null });

    await db.delete(payments);
    await db.delete(bookings);
    await db.delete(events);
    await db.update(hostPayoutAccounts).set({ splitApprovedAt: now, splitApprovedBy: "admin" });
    const splitEventId = await heldBooking();
    const splitting = fakeGateway();
    await startCheckout(db, splitting, { payer, eventId: splitEventId, now, urls, feeBasisPoints: 750 });
    expect(splitting.startCheckout).toHaveBeenCalledWith(expect.objectContaining({ split: { subaccountId: "sub-host", medaShare: 0.075 } }));
    expect((await db.select().from(payments))[0]).toMatchObject({ payoutSubaccountId: "sub-host", medaFeeSantim: 2250 });
    await db.delete(hostPayoutAccounts);
  });

  it("reuses an open checkout instead of starting a second one", async () => {
    const eventId = await heldBooking();
    const gateway = fakeGateway();
    const first = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    const second = await startCheckout(db, gateway, { payer, eventId, now: later, urls, feeBasisPoints: 500 });
    expect(second).toEqual(first);
    expect(gateway.startCheckout).toHaveBeenCalledTimes(1);
  });

  it("refuses without a held booking, and marks the payment failed when Chapa refuses", async () => {
    const [{ id }] = await db.insert(events).values(game).returning({ id: events.id });
    expect(await startCheckout(db, fakeGateway(), { payer, eventId: id, now, urls, feeBasisPoints: 500 })).toEqual({ ok: false, reason: "no-held-booking" });
    expect(await startCheckout(db, fakeGateway(), { payer, eventId: "nope", now, urls, feeBasisPoints: 500 })).toEqual({ ok: false, reason: "no-held-booking" });

    const eventId = await heldBooking();
    const broken = fakeGateway();
    broken.startCheckout.mockRejectedValue(new Error("Chapa is down"));
    await expect(startCheckout(db, broken, { payer, eventId, now, urls, feeBasisPoints: 500 })).rejects.toThrow("Chapa is down");
    expect((await db.select().from(payments))[0].status).toBe("failed");
  });

  it("won't start a checkout for a held booking once an admin banned the host", async () => {
    const eventId = await heldBooking();
    await db.insert(accountBans).values({ userId: game.organizerId as string, reason: "Fake events", bannedBy: "admin", bannedAt: now });
    const gateway = fakeGateway();
    expect(await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 })).toEqual({ ok: false, reason: "host-banned" });
    expect(gateway.startCheckout).not.toHaveBeenCalled();
    expect(await db.select().from(payments)).toEqual([]);
  });

  it("takes no money while reports have paused the event's sales (issue #85)", async () => {
    const eventId = await heldBooking();
    await db.update(events).set({ salesPausedAt: now }).where(eq(events.id, eventId));
    const gateway = fakeGateway();
    expect(await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 })).toEqual({ ok: false, reason: "sales-paused" });
    expect(gateway.startCheckout).not.toHaveBeenCalled();
  });

  it("takes no money while the event waits for review (issue #86)", async () => {
    const eventId = await heldBooking();
    await db.update(events).set({ reviewHeldAt: now, reviewFlags: ["changed-after-sales"] }).where(eq(events.id, eventId));
    const gateway = fakeGateway();
    expect(await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 })).toEqual({ ok: false, reason: "in-review" });
    expect(gateway.startCheckout).not.toHaveBeenCalled();
  });

  it("confirms the booking only after Chapa verifies it, notifying guest and host, once", async () => {
    const eventId = await heldBooking();
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");

    // New sales may be off while existing money still needs settlement (MED-16).
    await db.update(featureFlags).set({ enabled: false }).where(eq(featureFlags.key, "chapa_payments"));
    const first = await confirmPayment(db, gateway, { txRef: started.txRef, now: later });
    const again = await confirmPayment(db, gateway, { txRef: started.txRef, now: later });

    expect(first).toMatchObject({ outcome: "paid", settledNow: true, eventId, amountSantim: 30000 });
    expect(again).toMatchObject({ outcome: "paid", settledNow: false });
    // Once settled, the answer comes from the database, even without Chapa.
    expect(await confirmPayment(db, null, { txRef: started.txRef, now: later })).toMatchObject({ outcome: "paid", settledNow: false });
    expect(gateway.verify).toHaveBeenCalledTimes(1);
    const [booking] = await db.select().from(bookings).where(eq(bookings.eventId, eventId));
    expect(booking).toMatchObject({ status: "confirmed", holdExpiresAt: null });
    const [payment] = await db.select().from(payments);
    expect(payment).toMatchObject({ status: "paid", chapaReference: "APref", verifiedAt: later });
    const told = await db.select({ userId: notifications.userId, kind: notifications.kind }).from(notifications);
    expect(told).toEqual(expect.arrayContaining([
      { userId: "guest", kind: "booking_confirmed" },
      { userId: "host", kind: "payment_received" },
    ]));
    expect(told).toHaveLength(2);
  });

  it("still settles when the host deleted their account while the guest paid", async () => {
    const eventId = await heldBooking();
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    await db.delete(users).where(eq(users.id, "host"));

    expect(await confirmPayment(db, gateway, { txRef: started.txRef, now: later })).toMatchObject({ outcome: "paid", settledNow: true });
    expect(await db.select({ userId: notifications.userId }).from(notifications)).toEqual([{ userId: "guest" }]);
  });

  it("settles once when the webhook and the return page arrive together", async () => {
    const eventId = await heldBooking();
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");

    const results = await Promise.all([1, 2, 3].map(() => confirmPayment(db, gateway, { txRef: started.txRef, now: later })));
    expect(results.filter((result) => "settledNow" in result && result.settledNow)).toHaveLength(1);
    expect(await db.select().from(notifications)).toHaveLength(2);
  });

  it("leaves the booking held when Chapa says failed, pending, or too little", async () => {
    for (const verdict of [{ status: "failed" as const }, { status: "pending" as const }, { amountSantim: 100 }]) {
      await db.delete(payments);
      await db.delete(bookings);
      await db.delete(events);
      const eventId = await heldBooking();
      const gateway = fakeGateway(verdict);
      const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
      if (!started.ok) throw new Error("expected a checkout");

      const result = await confirmPayment(db, gateway, { txRef: started.txRef, now: later });
      expect(result.outcome).toBe(verdict.status === "pending" ? "pending" : "failed");
      expect((await db.select().from(bookings))[0].status).toBe("pending");
    }
  });

  it("owes the money back when the hold ran out and the spots went to someone else", async () => {
    const eventId = await heldBooking(2);
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    const afterHold = new Date(now.getTime() + 20 * 60_000);
    await reserveSpots(db, { countHold, eventId, user: { id: "other" }, spots: 2, now: afterHold });

    const result = await confirmPayment(db, gateway, { txRef: started.txRef, now: afterHold });

    expect(result).toMatchObject({ outcome: "refund_due", settledNow: true });
    expect((await db.select().from(bookings).where(eq(bookings.userId, "guest")))[0].status).toBe("pending");
  });

  it.each(["refund_pending", "refunded"] as const)("leaves a %s payment alone when Chapa's callback or the return page comes again", async (status) => {
    const eventId = await heldBooking(2);
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    await db.update(payments).set({ status }).where(eq(payments.txRef, started.txRef));

    const result = await confirmPayment(db, gateway, { txRef: started.txRef, now });

    expect(result).toMatchObject({ outcome: "refund_due", settledNow: false });
    expect(gateway.verify).not.toHaveBeenCalled();
    expect((await db.select().from(payments))[0].status).toBe(status);
    expect((await db.select().from(bookings).where(eq(bookings.userId, "guest")))[0].status).toBe("pending");
  });

  it("never overbooks when the hold lapses and the spots go to someone else while Chapa verifies", async () => {
    const eventId = await heldBooking(2);
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    const afterHold = new Date(now.getTime() + 20 * 60_000);
    expect(await reserveSpots(db, { countHold, eventId, user: { id: "other" }, spots: 2, now: afterHold })).toMatchObject({ ok: true });

    // Settlement read its clock before the hold ran out, so the hold still looks live to it.
    const result = await confirmPayment(db, gateway, { txRef: started.txRef, now });

    expect(result).toMatchObject({ outcome: "refund_due", settledNow: true });
    expect((await db.select().from(bookings).where(eq(bookings.userId, "guest")))[0].status).toBe("pending");
  });

  it("owes the money back, without reviving the booking, when the host cancelled while the guest paid", async () => {
    const eventId = await heldBooking(2);
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    expect(await cancelHostedEvent(db, { eventId, hostId: game.organizerId as string, now })).toMatchObject({ ok: true });

    const result = await confirmPayment(db, gateway, { txRef: started.txRef, now });

    expect(result).toMatchObject({ outcome: "refund_due", settledNow: true });
    expect((await db.select().from(bookings).where(eq(bookings.userId, "guest")))[0].status).toBe("cancelled");
  });

  it("owes the money back, without confirming the booking, when an admin banned the host while the guest paid", async () => {
    const eventId = await heldBooking(2);
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    await db.insert(accountBans).values({ userId: game.organizerId as string, reason: "Fake events", bannedBy: "admin", bannedAt: now });

    const result = await confirmPayment(db, gateway, { txRef: started.txRef, now });

    expect(result).toMatchObject({ outcome: "refund_due", settledNow: true });
    expect((await db.select().from(bookings).where(eq(bookings.userId, "guest")))[0].status).toBe("pending");
    expect(await db.select().from(notifications).where(eq(notifications.kind, "payment_received"))).toEqual([]);
  });

  it("owes the money back when the guest rebooked more spots after an old checkout", async () => {
    const eventId = await heldBooking(1);
    const gateway = fakeGateway();
    const started = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    const afterHold = new Date(now.getTime() + 20 * 60_000);
    expect(await reserveSpots(db, { countHold, eventId, user: payer, spots: 3, now: afterHold })).toMatchObject({ ok: true });

    const result = await confirmPayment(db, gateway, { txRef: started.txRef, now: afterHold });

    expect(result).toMatchObject({ outcome: "refund_due", settledNow: true });
    expect((await db.select().from(bookings).where(eq(bookings.userId, "guest")))[0]).toMatchObject({ status: "pending", spots: 3 });
  });

  it("owes a second payment for the same booking back instead of confirming it twice", async () => {
    const eventId = await heldBooking(2);
    const gateway = fakeGateway();
    const first = await startCheckout(db, gateway, { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!first.ok) throw new Error("expected a checkout");
    const [payment] = await db.select().from(payments);
    const secondRef = "meda-ffffffffffffffffffffffffffffffff";
    await db.insert(payments).values({ ...payment, id: undefined, txRef: secondRef, checkoutUrl: null });

    expect(await confirmPayment(db, gateway, { txRef: first.txRef, now })).toMatchObject({ outcome: "paid" });
    expect(await confirmPayment(db, gateway, { txRef: secondRef, now })).toMatchObject({ outcome: "refund_due", settledNow: true });
    const statuses = (await db.select().from(payments)).map((row) => [row.txRef, row.status]);
    expect(statuses).toEqual(expect.arrayContaining([[first.txRef, "paid"], [secondRef, "refund_due"]]));
  });

  it("refuses to settle an unverified payment without Chapa", async () => {
    const eventId = await heldBooking();
    const started = await startCheckout(db, fakeGateway(), { payer, eventId, now, urls, feeBasisPoints: 500 });
    if (!started.ok) throw new Error("expected a checkout");
    await expect(confirmPayment(db, null, { txRef: started.txRef, now })).rejects.toThrow(/CHAPA_SECRET_KEY/);
  });

  it("ignores tx_refs Meda didn't make", async () => {
    const gateway = fakeGateway();
    expect(await confirmPayment(db, gateway, { txRef: "bogus", now })).toEqual({ outcome: "unknown" });
    expect(await confirmPayment(db, gateway, { txRef: "meda-00000000000000000000000000000000", now })).toEqual({ outcome: "unknown" });
    expect(gateway.verify).not.toHaveBeenCalled();
  });
});
