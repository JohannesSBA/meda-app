import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { chapaAmountToSantim, santimToChapaAmount, type VerifiedTransaction } from "@/lib/payments/rules";

/**
 * Meda's only door to Chapa (https://developer.chapa.co). The rest of the app depends on
 * `PaymentGateway`, so Chapa can be faked in tests or swapped later. The secret key stays on the
 * server and is never logged.
 */

export const DEFAULT_CHAPA_API_URL = "https://api.chapa.co";

export type CheckoutRequest = {
  txRef: string;
  amountSantim: number;
  email: string;
  firstName: string;
  lastName: string;
  title: string;
  description: string;
  callbackUrl: string;
  returnUrl: string;
};

export type PaymentGateway = {
  /** Starts a hosted checkout and returns the page to send the person to. */
  startCheckout(request: CheckoutRequest): Promise<{ checkoutUrl: string }>;
  /** Asks Chapa what happened to the transaction. */
  verify(txRef: string): Promise<VerifiedTransaction>;
};

export class ChapaError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ChapaError";
  }
}

type Env = Record<string, string | undefined>;

export type ChapaConfig = { secretKey: string; apiUrl: string; webhookSecret: string | null };

/** Reads Chapa's settings, or null when payments aren't set up (no CHAPA_SECRET_KEY). */
export function readChapaConfig(env: Env = process.env): ChapaConfig | null {
  const secretKey = env.CHAPA_SECRET_KEY?.trim();
  if (!secretKey) return null;
  const apiUrl = env.CHAPA_API_URL?.trim() || DEFAULT_CHAPA_API_URL;
  if (!URL.canParse(apiUrl)) throw new Error(`CHAPA_API_URL must be a URL; got "${apiUrl}"`);
  return { secretKey, apiUrl: apiUrl.replace(/\/$/, ""), webhookSecret: env.CHAPA_WEBHOOK_SECRET?.trim() || null };
}

/** Chapa limits: title up to 16 characters, description letters, digits, spaces, - _ . only. */
function chapaText(value: string, max: number): string {
  return value.replace(/[^\p{L}\p{N} ._-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, max) || "Meda";
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response.json().catch(() => null);
  return body && typeof body === "object" ? (body as Record<string, unknown>) : {};
}

export function createChapaGateway({
  secretKey,
  apiUrl,
  fetchImpl = fetch,
}: {
  secretKey: string;
  apiUrl: string;
  fetchImpl?: typeof fetch;
}): PaymentGateway {
  const headers = { Authorization: `Bearer ${secretKey}`, "Content-Type": "application/json" };
  return {
    async startCheckout(request) {
      const response = await fetchImpl(`${apiUrl}/v1/transaction/initialize`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          amount: santimToChapaAmount(request.amountSantim),
          currency: "ETB",
          email: request.email,
          first_name: request.firstName,
          last_name: request.lastName,
          tx_ref: request.txRef,
          callback_url: request.callbackUrl,
          return_url: request.returnUrl,
          customization: { title: chapaText(request.title, 16), description: chapaText(request.description, 50) },
        }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = await readJson(response);
      const data = body.data as { checkout_url?: unknown } | undefined;
      if (!response.ok || body.status !== "success" || typeof data?.checkout_url !== "string") {
        throw new ChapaError(`Chapa refused to start checkout: ${String(body.message ?? response.statusText)}`, response.status);
      }
      return { checkoutUrl: data.checkout_url };
    },

    async verify(txRef) {
      const response = await fetchImpl(`${apiUrl}/v1/transaction/verify/${encodeURIComponent(txRef)}`, {
        headers,
        signal: AbortSignal.timeout(15_000),
      });
      const body = await readJson(response);
      const data = (body.data ?? {}) as Record<string, unknown>;
      // Chapa answers 404/400 with status "failed" for a transaction it doesn't know or that failed.
      if (!response.ok && response.status >= 500) throw new ChapaError(`Chapa verify failed: ${response.status}`, response.status);
      const status = data.status === "success" ? "success" : data.status === "pending" ? "pending" : "failed";
      return {
        status: response.ok ? status : "failed",
        txRef: typeof data.tx_ref === "string" ? data.tx_ref : txRef,
        amountSantim: chapaAmountToSantim(data.amount),
        currency: typeof data.currency === "string" ? data.currency : null,
        reference: typeof data.reference === "string" ? data.reference : null,
      };
    },
  };
}

function sameHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/**
 * Checks a Chapa webhook. Chapa signs with the webhook secret set in its dashboard:
 * `x-chapa-signature` is HMAC-SHA256 (hex) of the body, and `chapa-signature` is HMAC-SHA256 of
 * the secret itself. Either one matching is enough. Even a valid webhook is only a hint: the
 * payment is confirmed by asking Chapa's verify endpoint.
 */
export function isValidChapaSignature({
  rawBody,
  headers,
  secret,
}: {
  rawBody: string;
  headers: Headers;
  secret: string;
}): boolean {
  const hmac = (value: string) => createHmac("sha256", secret).update(value).digest("hex");
  const bodySignature = headers.get("x-chapa-signature");
  if (bodySignature) {
    const candidates = [rawBody];
    try {
      // Chapa's own example signs JSON.stringify of the parsed body.
      candidates.push(JSON.stringify(JSON.parse(rawBody)));
    } catch {
      return false;
    }
    if (candidates.some((candidate) => sameHex(hmac(candidate), bodySignature))) return true;
  }
  const secretSignature = headers.get("chapa-signature");
  return Boolean(secretSignature && sameHex(hmac(secret), secretSignature));
}
