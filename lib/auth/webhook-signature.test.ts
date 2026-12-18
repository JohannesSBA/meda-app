// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createWebhookSigner } from "@/lib/auth/testing/sign-webhook";
import { createWebhookVerifier, WebhookVerificationError } from "@/lib/auth/webhook-signature";

const NOW = 1_766_000_000_000;
const body = JSON.stringify({ event_id: "e1", event_type: "send.otp" });

function setup() {
  const signer = createWebhookSigner();
  const fetchImpl = vi.fn<typeof fetch>().mockImplementation(async () => Response.json(signer.jwks));
  let now = NOW;
  const verify = createWebhookVerifier({
    jwksUrl: "https://auth.example/meda_app/auth/.well-known/jwks.json",
    fetchImpl,
    now: () => now,
  });
  return { signer, fetchImpl, verify, advance: (ms: number) => (now += ms) };
}

describe("createWebhookVerifier", () => {
  it("accepts a correctly signed body and returns the parsed payload", async () => {
    const { signer, fetchImpl, verify } = setup();
    await expect(verify(body, signer.signedHeaders(body, NOW))).resolves.toEqual({
      event_id: "e1",
      event_type: "send.otp",
    });
    expect(fetchImpl).toHaveBeenCalledWith("https://auth.example/meda_app/auth/.well-known/jwks.json", expect.anything());
  });

  it("caches the JWKS between deliveries", async () => {
    const { signer, fetchImpl, verify } = setup();
    await verify(body, signer.signedHeaders(body, NOW));
    await verify(body, signer.signedHeaders(body, NOW));
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects a body that was changed after signing", async () => {
    const { signer, verify } = setup();
    const headers = signer.signedHeaders(body, NOW);
    await expect(verify(body.replace("e1", "e2"), headers)).rejects.toThrow(/Invalid webhook signature/);
  });

  it("rejects a signature from another key", async () => {
    const { verify } = setup();
    const stranger = createWebhookSigner();
    await expect(verify(body, stranger.signedHeaders(body, NOW))).rejects.toThrow(/Invalid webhook signature/);
  });

  it("rejects old deliveries, missing headers and unknown keys", async () => {
    const { signer, verify, fetchImpl } = setup();
    await expect(verify(body, signer.signedHeaders(body, NOW - 6 * 60_000))).rejects.toThrow(/too old/);
    await expect(verify(body, new Headers())).rejects.toBeInstanceOf(WebhookVerificationError);
    await expect(verify(body, signer.signedHeaders(body, NOW, "other-key"))).rejects.toThrow(/not in the JWKS/);
    // An unknown key refetches once, not on every request.
    await expect(verify(body, signer.signedHeaders(body, NOW, "other-key"))).rejects.toThrow(/not in the JWKS/);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("rejects a signature that is not a detached JWS", async () => {
    const { signer, verify } = setup();
    const headers = signer.signedHeaders(body, NOW);
    headers.set("neon-better-auth-signature", "a.b.c");
    await expect(verify(body, headers)).rejects.toThrow(/detached JWS/);
  });
});
