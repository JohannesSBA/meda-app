import "server-only";
import { featureEnabled } from "@/lib/feature-flags/service";
import { appUrl } from "@/lib/app-url";
import { getDb } from "@/lib/db/client";
import { appEmailSender } from "@/lib/email/app-sender";
import { reportError, withErrorReporting } from "@/lib/errors";
import { createChapaGateway, readChapaConfig, type PaymentGateway, type RefundGateway } from "@/lib/payments/chapa";
import { confirmPayment, startCheckout, type ConfirmResult, type Payer, type StartCheckoutResult } from "@/lib/payments/checkout";
import { paymentReceiptEmail } from "@/lib/payments/emails";
import { checkChapaRefund, markRefundedByHand, refundWithChapa, retryChapaRefund, type ChapaRefundResult, type RefundResult } from "@/lib/payments/refunds";
import { type RefundNotice } from "@/lib/payments/rules";
import { readFeeBasisPoints } from "@/lib/payouts/rules";
import { namesFor } from "@/lib/people/queries";
import { eventPath, paymentReturnPath, ticketPath } from "@/lib/routes";

/** Chapa callback route: Chapa calls it (GET) when a payment finishes. */
export const CHAPA_CALLBACK_PATH = "/api/payments/chapa/callback";

/** The gateway from CHAPA_* settings, or null when payments aren't set up. */
function gateway(): (PaymentGateway & RefundGateway) | null {
  const config = readChapaConfig();
  return config ? createChapaGateway(config) : null;
}

/** Sends the person to Chapa to pay for their held booking. */
export const payForBooking = withErrorReporting(
  ({ payer, eventId }: { payer: Payer; eventId: string; now: Date }) => ({
    operation: "payments.start",
    userId: payer.id,
    details: { eventId },
  }),
  async ({ payer, eventId, now }: { payer: Payer; eventId: string; now: Date }): Promise<StartCheckoutResult | { ok: false; reason: "payments-off" }> => {
    if (!(await featureEnabled("chapa_payments"))) return { ok: false, reason: "payments-off" };
    const chapa = gateway();
    if (!chapa) return { ok: false, reason: "payments-off" };
    return startCheckout(getDb(), chapa, {
      payer,
      eventId,
      now,
      feeBasisPoints: readFeeBasisPoints(),
      urls: (txRef) => ({ returnUrl: appUrl(paymentReturnPath(txRef)), callbackUrl: appUrl(CHAPA_CALLBACK_PATH) }),
    });
  },
);

/**
 * Settles a payment by asking Chapa (from the return page, the callback or the webhook). Sends
 * the receipt once, and alerts the owner when money is owed back.
 */
export const settlePayment = withErrorReporting(
  ({ txRef }: { txRef: string; now: Date }) => ({ operation: "payments.settle", details: { txRef } }),
  async ({ txRef, now }: { txRef: string; now: Date }): Promise<ConfirmResult> => {
    const result = await confirmPayment(getDb(), gateway(), { txRef, now });
    if (result.outcome === "refund_due" && result.settledNow) {
      await reportError(new Error("Chapa took a payment whose spots were gone; refund it in Chapa"), {
        operation: "payments.refund_due",
        userId: result.userId ?? undefined,
        details: { txRef, eventId: result.eventId },
      });
    }
    if (result.outcome === "paid" && result.settledNow) await emailReceipt(result);
    return result;
  },
);

async function emailReceipt(result: Extract<ConfirmResult, { outcome: "paid" | "refund_due" }>): Promise<void> {
  try {
    const send = appEmailSender();
    if (!send || !result.payerEmail) return;
    const payer = result.userId ? (await namesFor(getDb(), [result.userId])).get(result.userId) : undefined;
    await send(
      paymentReceiptEmail({
        to: result.payerEmail,
        name: payer ?? "",
        event: result.event,
        amountSantim: result.amountSantim,
        txRef: result.txRef,
        link: appUrl(result.bookingId ? ticketPath(result.bookingId) : result.eventId ? eventPath(result.eventId) : "/"),
      }),
    );
  } catch (error) {
    await reportError(error, { operation: "payments.receipt_email", userId: result.userId ?? undefined, details: { txRef: result.txRef } });
  }
}


function noticeFor(result: RefundResult): RefundNotice {
  if (!result.ok) return "not-owed";
  if (result.status === "refund_pending") return "waiting";
  return result.status === "refunded" ? "refunded" : "owed-again";
}

/** The notice for asking Chapa to refund; an unclear or refused answer is reported first. */
async function chapaNotice(
  result: ChapaRefundResult,
  { operation, adminId, paymentId, retry }: { operation: string; adminId?: string; paymentId: string; retry: boolean },
): Promise<RefundNotice> {
  if (result.ok) return "sent";
  if ("error" in result) {
    await reportError(result.error, { operation, userId: adminId, details: { paymentId, outcome: result.reason } });
    if (result.reason === "unconfirmed") return "unconfirmed";
    return retry ? "retry-refused" : "chapa-refused";
  }
  if (result.reason === "no-chapa-reference") return "no-reference";
  return "not-owed";
}

/**
 * Refunds an owed payment through Chapa (issue #58). A refusal or unclear answer from Chapa is
 * reported and becomes a notice, so the admin can try again or refund by hand.
 */
export const refundPayment = withErrorReporting(
  ({ paymentId, adminId }: { paymentId: string; adminId: string; now: Date }) => ({ operation: "payments.refund", userId: adminId, details: { paymentId } }),
  async ({ paymentId, adminId, now }: { paymentId: string; adminId: string; now: Date }): Promise<RefundNotice> => {
    const chapa = gateway();
    if (!chapa) return "payments-off";
    const result = await refundWithChapa(getDb(), chapa, { paymentId, adminId, now });
    return chapaNotice(result, { operation: "payments.refund", adminId, paymentId, retry: false });
  },
);

/** Sends a refund Chapa never clearly answered again, with the same reference. */
export const retryRefund = withErrorReporting(
  ({ paymentId, adminId }: { paymentId: string; adminId: string; now: Date }) => ({ operation: "payments.refund_retry", userId: adminId, details: { paymentId } }),
  async ({ paymentId, adminId, now }: { paymentId: string; adminId: string; now: Date }): Promise<RefundNotice> => {
    const chapa = gateway();
    if (!chapa) return "payments-off";
    const result = await retryChapaRefund(getDb(), chapa, { paymentId, now });
    return chapaNotice(result, { operation: "payments.refund_retry", adminId, paymentId, retry: true });
  },
);

/** Asks Chapa whether a refund it was sent is done. */
export const checkRefund = withErrorReporting(
  ({ paymentId }: { paymentId: string; now: Date }) => ({ operation: "payments.refund_check", details: { paymentId } }),
  async ({ paymentId, now }: { paymentId: string; now: Date }): Promise<RefundNotice> => {
    const chapa = gateway();
    if (!chapa) return "payments-off";
    return noticeFor(await checkChapaRefund(getDb(), chapa, { paymentId, now }));
  },
);

/** Records a refund an admin made by hand in Chapa's dashboard. */
export const recordManualRefund = withErrorReporting(
  ({ paymentId, adminId }: { paymentId: string; adminId: string; now: Date }) => ({ operation: "payments.refund_manual", userId: adminId, details: { paymentId } }),
  async ({ paymentId, adminId, now }: { paymentId: string; adminId: string; now: Date }): Promise<RefundNotice> =>
    noticeFor(await markRefundedByHand(getDb(), { paymentId, adminId, now })),
);
