import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, payments, userProfiles, type PaymentRow } from "@/lib/db/schema";
import type { RefundGateway } from "@/lib/payments/chapa";
import { OPEN_REFUND_STATUSES, refundOutcome, TX_REF_PREFIX } from "@/lib/payments/rules";
import { pageWindow, toPage, type Page } from "@/lib/pagination";
import { isUuid } from "@/lib/uuid";

/**
 * Money Meda owes back, and paying it back (issue #58). Only admins reach these (lib/admin); the
 * callers check that. Each change locks the payment's row first, so two admins (or two clicks)
 * can't refund the same payment twice.
 */

/** One payment on the admin refunds page. */
export type OpenRefund = {
  id: string;
  txRef: string;
  chapaReference: string | null;
  amountSantim: number;
  status: (typeof OPEN_REFUND_STATUSES)[number];
  /** The guest's remembered name, else the email they paid with; both are gone once their account is deleted. */
  guestName: string | null;
  payerEmail: string | null;
  eventTitle: string | null;
  paidAt: Date;
  refundRequestedAt: Date | null;
};

/** Payments still owed back or waiting on Chapa, oldest first, a page at a time. */
export async function listOpenRefunds(db: Database, { page }: { page: number }): Promise<Page<OpenRefund>> {
  const { limit, offset } = pageWindow(page);
  const rows = await db
    .select({
      id: payments.id,
      txRef: payments.txRef,
      chapaReference: payments.chapaReference,
      amountSantim: payments.amountSantim,
      status: payments.status,
      guestName: userProfiles.name,
      payerEmail: payments.payerEmail,
      eventTitle: events.title,
      paidAt: sql<Date>`coalesce(${payments.verifiedAt}, ${payments.createdAt})`.mapWith(payments.createdAt),
      refundRequestedAt: payments.refundRequestedAt,
    })
    .from(payments)
    .leftJoin(events, eq(events.id, payments.eventId))
    .leftJoin(userProfiles, eq(userProfiles.userId, payments.userId))
    .where(inArray(payments.status, [...OPEN_REFUND_STATUSES]))
    .orderBy(asc(payments.createdAt), asc(payments.id))
    .limit(limit)
    .offset(offset);
  // The where clause keeps only open refund statuses, which the column type can't know.
  return toPage(rows as OpenRefund[], page);
}

async function lockPayment(tx: Database, paymentId: string): Promise<PaymentRow | null> {
  if (!isUuid(paymentId)) return null;
  const [row] = await tx.select().from(payments).where(eq(payments.id, paymentId)).for("update");
  return row ?? null;
}

export type RefundResult =
  | { ok: true; status: "refund_pending" | "refunded" | "refund_due" }
  | { ok: false; reason: "not-found" | "not-owed" | "not-pending" | "no-chapa-reference" };

/** A unique reference for each refund we ask Chapa for (Chapa wants one per refund). */
function refundReference(payment: PaymentRow, now: Date): string {
  return `${TX_REF_PREFIX}refund-${payment.id.replaceAll("-", "")}-${now.getTime()}`;
}

/**
 * Asks Chapa to refund a payment that is owed back, and records that it was asked. The payment's
 * row stays locked while Chapa answers, so a second click waits and then finds it no longer owed.
 * If Chapa refuses, the error is thrown and nothing changes.
 */
export async function refundWithChapa(
  db: Database,
  gateway: RefundGateway,
  { paymentId, adminId, now }: { paymentId: string; adminId: string; now: Date },
): Promise<RefundResult> {
  if (!adminId) throw new Error("refundWithChapa needs the admin's id");
  return db.transaction(async (tx) => {
    const payment = await lockPayment(tx, paymentId);
    if (!payment) return { ok: false, reason: "not-found" };
    if (payment.status !== "refund_due") return { ok: false, reason: "not-owed" };
    // Chapa's refund API needs Chapa's own reference, saved when the payment was verified.
    if (!payment.chapaReference) return { ok: false, reason: "no-chapa-reference" };
    const { refId } = await gateway.refund({
      chapaReference: payment.chapaReference,
      txRef: payment.txRef,
      reason: "Meda booking refund",
      reference: refundReference(payment, now),
    });
    await tx
      .update(payments)
      .set({ status: "refund_pending", refundReference: refId, refundMethod: "chapa", refundedBy: adminId, refundRequestedAt: now, updatedAt: now })
      .where(eq(payments.id, payment.id));
    return { ok: true, status: "refund_pending" };
  });
}

/**
 * Asks Chapa whether a refund it was sent is done. Done: refunded. Reversed (the money went back
 * to Meda's balance): owed again, so it can be refunded another way. Otherwise it keeps waiting.
 */
export async function checkChapaRefund(
  db: Database,
  gateway: RefundGateway,
  { paymentId, now }: { paymentId: string; now: Date },
): Promise<RefundResult> {
  return db.transaction(async (tx) => {
    const payment = await lockPayment(tx, paymentId);
    if (!payment) return { ok: false, reason: "not-found" };
    if (payment.status !== "refund_pending" || !payment.refundReference) return { ok: false, reason: "not-pending" };
    const outcome = refundOutcome((await gateway.refundStatus(payment.refundReference)).status);
    if (outcome === "pending") return { ok: true, status: "refund_pending" };
    if (outcome === "refunded") {
      await tx.update(payments).set({ status: "refunded", refundedAt: now, updatedAt: now }).where(eq(payments.id, payment.id));
      return { ok: true, status: "refunded" };
    }
    await tx
      .update(payments)
      .set({ status: "refund_due", refundReference: null, refundMethod: null, refundedBy: null, refundRequestedAt: null, updatedAt: now })
      .where(eq(payments.id, payment.id));
    return { ok: true, status: "refund_due" };
  });
}

/** Records a refund an admin made by hand (in Chapa's dashboard), for a payment owed or waiting on Chapa. */
export async function markRefundedByHand(
  db: Database,
  { paymentId, adminId, now }: { paymentId: string; adminId: string; now: Date },
): Promise<RefundResult> {
  if (!adminId) throw new Error("markRefundedByHand needs the admin's id");
  if (!isUuid(paymentId)) return { ok: false, reason: "not-found" };
  const updated = await db
    .update(payments)
    .set({ status: "refunded", refundMethod: "manual", refundedBy: adminId, refundedAt: now, updatedAt: now })
    .where(and(eq(payments.id, paymentId), inArray(payments.status, [...OPEN_REFUND_STATUSES])))
    .returning({ id: payments.id });
  if (updated.length > 0) return { ok: true, status: "refunded" };
  const [exists] = await db.select({ id: payments.id }).from(payments).where(eq(payments.id, paymentId));
  return { ok: false, reason: exists ? "not-owed" : "not-found" };
}
