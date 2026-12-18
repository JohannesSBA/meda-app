// @vitest-environment node
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, payments, userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import { ChapaError, type RefundGateway } from "@/lib/payments/chapa";
import { checkChapaRefund, listOpenRefunds, markRefundedByHand, refundWithChapa } from "@/lib/payments/refunds";

const NOW = new Date("2026-12-18T10:00:00Z");
const ADMIN = "admin-1";

let db: Database;
let close: () => Promise<void>;
let eventId: string;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

beforeEach(async () => {
  await db.delete(payments);
  await db.delete(events);
  await db.delete(userProfiles);
  [{ id: eventId }] = await db
    .insert(events)
    .values({
      title: "Sunday run club",
      kind: "Run club",
      venue: "Meskel Square",
      area: "Kirkos",
      latitude: 9.0107,
      longitude: 38.7613,
      startsAt: new Date("2026-12-20T04:00:00Z"),
      durationMinutes: 90,
      priceSantim: 15000,
      capacity: 10,
      organizerId: "host",
    })
    .returning({ id: events.id });
});

let refs = 0;
async function addPayment(values: Partial<typeof payments.$inferInsert> = {}): Promise<string> {
  refs += 1;
  const [row] = await db
    .insert(payments)
    .values({ txRef: `meda-${String(refs).padStart(32, "0")}`, eventId, userId: "guest", payerEmail: "g@example.com", amountSantim: 15000, spots: 1, status: "refund_due", ...values })
    .returning({ id: payments.id });
  return row.id;
}

const statusOf = async (id: string) => (await db.select().from(payments).where(eq(payments.id, id)))[0];

function fakeGateway(overrides: Partial<RefundGateway> = {}): RefundGateway {
  return {
    refund: vi.fn<RefundGateway["refund"]>().mockResolvedValue({ refId: "RF-1" }),
    refundStatus: vi.fn<RefundGateway["refundStatus"]>().mockResolvedValue({ status: "initiated" }),
    ...overrides,
  };
}

describe("listOpenRefunds", () => {
  it("lists payments owed back or waiting on Chapa, oldest first, with guest and event", async () => {
    await db.insert(userProfiles).values({ userId: "guest", name: "Derartu Tulu" });
    const older = await addPayment({ createdAt: new Date("2026-12-10T08:00:00Z"), verifiedAt: new Date("2026-12-10T08:05:00Z"), chapaReference: "APabc" });
    const waiting = await addPayment({ status: "refund_pending", createdAt: new Date("2026-12-11T08:00:00Z"), refundRequestedAt: NOW });
    await addPayment({ status: "paid" });
    await addPayment({ status: "refunded" });
    const anonymous = await addPayment({ userId: null, payerEmail: null, eventId: null, createdAt: new Date("2026-12-12T08:00:00Z") });

    const page = await listOpenRefunds(db, { page: 1 });

    expect(page.items.map((item) => item.id)).toEqual([older, waiting, anonymous]);
    expect(page.items[0]).toMatchObject({
      status: "refund_due",
      guestName: "Derartu Tulu",
      payerEmail: "g@example.com",
      eventTitle: "Sunday run club",
      amountSantim: 15000,
      chapaReference: "APabc",
      paidAt: new Date("2026-12-10T08:05:00Z"),
    });
    expect(page.items[1]).toMatchObject({ status: "refund_pending", refundRequestedAt: NOW, paidAt: new Date("2026-12-11T08:00:00Z") });
    expect(page.items[2]).toMatchObject({ guestName: null, payerEmail: null, eventTitle: null });
    expect(page.hasNextPage).toBe(false);
  });
});

describe("refundWithChapa", () => {
  const owed = () => addPayment({ chapaReference: "APchapa1" });

  it("asks Chapa to refund an owed payment by Chapa's reference and records who asked and Chapa's ref_id", async () => {
    const id = await owed();
    const gateway = fakeGateway();

    expect(await refundWithChapa(db, gateway, { paymentId: id, adminId: ADMIN, now: NOW })).toEqual({ ok: true, status: "refund_pending" });

    const row = await statusOf(id);
    expect(gateway.refund).toHaveBeenCalledWith({ chapaReference: "APchapa1", txRef: row.txRef, reason: "Meda booking refund", reference: expect.stringMatching(/^meda-refund-[0-9a-f]{32}-\d+$/) });
    expect(row).toMatchObject({ status: "refund_pending", refundReference: "RF-1", refundMethod: "chapa", refundedBy: ADMIN, refundRequestedAt: NOW });
  });

  it("refunds once when asked twice at the same time", async () => {
    const id = await owed();
    const gateway = fakeGateway();
    const results = await Promise.all([
      refundWithChapa(db, gateway, { paymentId: id, adminId: ADMIN, now: NOW }),
      refundWithChapa(db, gateway, { paymentId: id, adminId: ADMIN, now: NOW }),
    ]);
    expect(results).toContainEqual({ ok: false, reason: "not-owed" });
    expect(gateway.refund).toHaveBeenCalledTimes(1);
  });

  it("doesn't ask Chapa without Chapa's reference for the payment", async () => {
    const id = await addPayment();
    const gateway = fakeGateway();
    expect(await refundWithChapa(db, gateway, { paymentId: id, adminId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "no-chapa-reference" });
    expect(gateway.refund).not.toHaveBeenCalled();
    expect((await statusOf(id)).status).toBe("refund_due");
  });

  it("changes nothing when Chapa refuses, and refuses payments that aren't owed or don't exist", async () => {
    const id = await owed();
    const refusing = fakeGateway({ refund: vi.fn().mockRejectedValue(new ChapaError("Chapa refused the refund: no balance", 400)) });
    await expect(refundWithChapa(db, refusing, { paymentId: id, adminId: ADMIN, now: NOW })).rejects.toBeInstanceOf(ChapaError);
    expect((await statusOf(id)).status).toBe("refund_due");

    const paid = await addPayment({ status: "paid" });
    expect(await refundWithChapa(db, fakeGateway(), { paymentId: paid, adminId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "not-owed" });
    expect(await refundWithChapa(db, fakeGateway(), { paymentId: "not-a-uuid", adminId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "not-found" });
  });
});

describe("checkChapaRefund", () => {
  const pending = () => addPayment({ status: "refund_pending", refundReference: "RF-9", refundMethod: "chapa", refundedBy: ADMIN, refundRequestedAt: NOW });

  it("marks the payment refunded once Chapa says so", async () => {
    const id = await pending();
    const gateway = fakeGateway({ refundStatus: vi.fn().mockResolvedValue({ status: "refunded" }) });
    expect(await checkChapaRefund(db, gateway, { paymentId: id, now: NOW })).toEqual({ ok: true, status: "refunded" });
    expect(gateway.refundStatus).toHaveBeenCalledWith("RF-9");
    expect(await statusOf(id)).toMatchObject({ status: "refunded", refundedAt: NOW, refundMethod: "chapa" });
  });

  it("keeps waiting while Chapa is processing, and owes it again when Chapa reversed it", async () => {
    const id = await pending();
    expect(await checkChapaRefund(db, fakeGateway(), { paymentId: id, now: NOW })).toEqual({ ok: true, status: "refund_pending" });
    expect((await statusOf(id)).status).toBe("refund_pending");

    const reversed = fakeGateway({ refundStatus: vi.fn().mockResolvedValue({ status: "reversed" }) });
    expect(await checkChapaRefund(db, reversed, { paymentId: id, now: NOW })).toEqual({ ok: true, status: "refund_due" });
    expect(await statusOf(id)).toMatchObject({ status: "refund_due", refundReference: null, refundMethod: null, refundedBy: null });
  });

  it("refuses a payment that isn't waiting on Chapa", async () => {
    const id = await addPayment();
    expect(await checkChapaRefund(db, fakeGateway(), { paymentId: id, now: NOW })).toEqual({ ok: false, reason: "not-pending" });
  });
});

describe("markRefundedByHand", () => {
  it("records a refund made in Chapa's dashboard, and only for money still owed", async () => {
    const id = await addPayment();
    expect(await markRefundedByHand(db, { paymentId: id, adminId: ADMIN, now: NOW })).toEqual({ ok: true, status: "refunded" });
    expect(await statusOf(id)).toMatchObject({ status: "refunded", refundMethod: "manual", refundedBy: ADMIN, refundedAt: NOW });

    expect(await markRefundedByHand(db, { paymentId: id, adminId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "not-owed" });
    expect(await markRefundedByHand(db, { paymentId: crypto.randomUUID(), adminId: ADMIN, now: NOW })).toEqual({ ok: false, reason: "not-found" });
  });
});
