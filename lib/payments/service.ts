import "server-only";
import { appUrl } from "@/lib/app-url";
import { getDb } from "@/lib/db/client";
import { appEmailSender } from "@/lib/email/app-sender";
import { reportError, withErrorReporting } from "@/lib/errors";
import { createChapaGateway, readChapaConfig, type PaymentGateway } from "@/lib/payments/chapa";
import { confirmPayment, startCheckout, type ConfirmResult, type Payer, type StartCheckoutResult } from "@/lib/payments/checkout";
import { paymentReceiptEmail } from "@/lib/payments/emails";
import { eventPath, paymentReturnPath, ticketPath } from "@/lib/routes";

/** Chapa callback route: Chapa calls it (GET) when a payment finishes. */
export const CHAPA_CALLBACK_PATH = "/api/payments/chapa/callback";

/** The gateway from CHAPA_* settings, or null when payments aren't set up. */
function gateway(): PaymentGateway | null {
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
    const chapa = gateway();
    if (!chapa) return { ok: false, reason: "payments-off" };
    return startCheckout(getDb(), chapa, {
      payer,
      eventId,
      now,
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
    await send(
      paymentReceiptEmail({
        to: result.payerEmail,
        name: "",
        eventTitle: result.eventTitle ?? "your event",
        amountSantim: result.amountSantim,
        txRef: result.txRef,
        link: appUrl(result.bookingId ? ticketPath(result.bookingId) : result.eventId ? eventPath(result.eventId) : "/"),
      }),
    );
  } catch (error) {
    await reportError(error, { operation: "payments.receipt_email", userId: result.userId ?? undefined, details: { txRef: result.txRef } });
  }
}
