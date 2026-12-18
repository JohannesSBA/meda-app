import "server-only";
import { createPublicKey, verify, type JsonWebKey } from "node:crypto";

/**
 * Verifies a Neon Auth (Managed Better Auth) webhook: an Ed25519 detached JWS over the
 * timestamp and raw body, signed with a key from the branch's JWKS.
 * https://neon.com/docs/auth/guides/webhooks#signature-verification
 */
export class WebhookVerificationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "WebhookVerificationError";
  }
}

type Jwk = JsonWebKey & { kid?: string };

type VerifierOptions = {
  /** `<NEON_AUTH_BASE_URL>/.well-known/jwks.json` */
  jwksUrl: string;
  fetchImpl?: typeof fetch;
  now?: () => number;
  /** Older deliveries are refused, so a captured request can't be replayed. Default 5 minutes. */
  maxAgeMs?: number;
  /** An unknown key id refetches the JWKS at most this often. Default 1 minute. */
  refetchAfterMs?: number;
};

const header = (headers: Headers, name: string) => headers.get(`neon-better-auth-${name}`);

export function createWebhookVerifier({
  jwksUrl,
  fetchImpl = fetch,
  now = Date.now,
  maxAgeMs = 5 * 60_000,
  refetchAfterMs = 60_000,
}: VerifierOptions) {
  let keys = new Map<string, Jwk>();
  let fetchedAt = Number.NEGATIVE_INFINITY;

  async function findKey(kid: string): Promise<Jwk | undefined> {
    if (!keys.has(kid) && now() - fetchedAt >= refetchAfterMs) {
      const response = await fetchImpl(jwksUrl, { signal: AbortSignal.timeout(5_000) });
      if (!response.ok) throw new Error(`JWKS request answered ${response.status}`);
      const body = (await response.json()) as { keys?: Jwk[] };
      keys = new Map((body.keys ?? []).filter((key) => key.kid).map((key) => [key.kid as string, key]));
      fetchedAt = now();
    }
    return keys.get(kid);
  }

  /** Returns the parsed payload, or throws WebhookVerificationError. */
  return async function verifyWebhook(rawBody: string, headers: Headers): Promise<unknown> {
    const signature = header(headers, "signature");
    const kid = header(headers, "signature-kid");
    const timestamp = header(headers, "timestamp");
    if (!signature || !kid || !timestamp) {
      throw new WebhookVerificationError("Missing Neon-Better-Auth-* signature headers");
    }

    const sentAt = Number(timestamp);
    if (!Number.isFinite(sentAt) || Math.abs(now() - sentAt) > maxAgeMs) {
      throw new WebhookVerificationError("Webhook timestamp is missing or too old");
    }

    const jwk = await findKey(kid);
    if (!jwk) throw new WebhookVerificationError(`Signing key ${kid} is not in the JWKS`);

    const [headerB64, emptyPayload, signatureB64, extra] = signature.split(".");
    if (emptyPayload !== "" || !headerB64 || !signatureB64 || extra !== undefined) {
      throw new WebhookVerificationError("Signature is not a detached JWS");
    }

    const payloadB64 = Buffer.from(rawBody, "utf8").toString("base64url");
    const signedPayloadB64 = Buffer.from(`${timestamp}.${payloadB64}`, "utf8").toString("base64url");
    let valid = false;
    try {
      valid = verify(
        null,
        Buffer.from(`${headerB64}.${signedPayloadB64}`),
        createPublicKey({ key: jwk, format: "jwk" }),
        Buffer.from(signatureB64, "base64url"),
      );
    } catch {
      valid = false;
    }
    if (!valid) throw new WebhookVerificationError("Invalid webhook signature");

    try {
      return JSON.parse(rawBody);
    } catch {
      throw new WebhookVerificationError("Webhook body is not JSON");
    }
  };
}
