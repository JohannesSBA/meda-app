import { withErrorReporting } from "@/lib/errors";
import { isValidChapaSignature, readChapaConfig } from "@/lib/payments/chapa";
import { isTxRef } from "@/lib/payments/rules";
import { settlePayment } from "@/lib/payments/service";

/**
 * Chapa's webhook (set its URL and secret in Chapa's dashboard). Only signed requests are read,
 * and even then the payment is settled by asking Chapa's verify endpoint, so a replayed or
 * repeated webhook changes nothing.
 */
export const POST = withErrorReporting({ operation: "payments.webhook" }, async (request: Request) => {
  const secret = readChapaConfig()?.webhookSecret;
  if (!secret) return Response.json({ error: "Webhooks are not set up" }, { status: 503 });

  const rawBody = await request.text();
  if (!isValidChapaSignature({ rawBody, headers: request.headers, secret })) {
    return Response.json({ error: "Bad signature" }, { status: 401 });
  }
  const body: unknown = JSON.parse(rawBody);
  const txRef = body && typeof body === "object" ? (body as { tx_ref?: unknown }).tx_ref : undefined;
  // Payouts and transactions Meda didn't start are acknowledged and ignored.
  if (!isTxRef(txRef)) return Response.json({ ignored: true });

  const result = await settlePayment({ txRef, now: new Date() });
  return Response.json({ outcome: result.outcome });
});
