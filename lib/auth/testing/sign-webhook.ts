import { generateKeyPairSync, sign } from "node:crypto";

/**
 * Test-only: signs webhook bodies the way Neon Auth does (Ed25519 detached JWS over
 * `timestamp.base64url(body)`), and serves the matching JWKS from a fake fetch.
 */
export function createWebhookSigner(kid = "test-key") {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const jwks = { keys: [{ ...publicKey.export({ format: "jwk" }), kid }] };

  function signedHeaders(rawBody: string, timestamp: number, signingKid = kid): Headers {
    const headerB64 = Buffer.from(JSON.stringify({ alg: "EdDSA", kid: signingKid })).toString("base64url");
    const payloadB64 = Buffer.from(`${timestamp}.${Buffer.from(rawBody).toString("base64url")}`).toString(
      "base64url",
    );
    const signature = sign(null, Buffer.from(`${headerB64}.${payloadB64}`), privateKey).toString("base64url");
    return new Headers({
      "content-type": "application/json",
      "neon-better-auth-signature": `${headerB64}..${signature}`,
      "neon-better-auth-signature-kid": signingKid,
      "neon-better-auth-timestamp": String(timestamp),
    });
  }

  return { jwks, signedHeaders };
}
