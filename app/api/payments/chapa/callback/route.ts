import { withErrorReporting } from "@/lib/errors";
import { isTxRef } from "@/lib/payments/rules";
import { settlePayment } from "@/lib/payments/service";

/**
 * Chapa calls this (GET, `?trx_ref=…&status=…`) when a payment finishes. Its status is never
 * trusted: the payment is settled by asking Chapa's verify endpoint (AGENTS.md §10).
 */
export const GET = withErrorReporting({ operation: "payments.callback" }, async (request: Request) => {
  const params = new URL(request.url).searchParams;
  const txRef = params.get("trx_ref") ?? params.get("tx_ref");
  if (!isTxRef(txRef)) return Response.json({ error: "Unknown transaction" }, { status: 400 });
  const result = await settlePayment({ txRef, now: new Date() });
  return Response.json({ outcome: result.outcome });
});
