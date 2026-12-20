import "server-only";
import { reportError } from "@/lib/errors";

/**
 * Tells the owner that deleting an account left paid bookings owed back (issue #88). Refunds
 * aren't sent automatically, so, like a guest cancelling, this reaches the owner as an alert.
 */
export async function reportRefundsOwed(userId: string, txRefs: string[]): Promise<void> {
  await reportError(new Error("A deleted account had paid bookings; refund them in Chapa"), {
    operation: "payments.refund_due",
    userId,
    details: { reason: "account-deleted", txRefs },
  });
}
