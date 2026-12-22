// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createWebhookSigner } from "@/lib/auth/testing/sign-webhook";

const AUTH_URL = "https://ep-test.neonauth.example.aws.neon.tech/meda_app/auth";

describe("POST /api/webhooks/neon-auth", () => {
  const signer = createWebhookSigner();
  let fetchMock: ReturnType<typeof vi.fn<typeof fetch>>;

  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("NEON_AUTH_BASE_URL", AUTH_URL);
    vi.stubEnv("NEON_AUTH_COOKIE_SECRET", "x".repeat(32));
    vi.stubEnv("APP_ENV", "");
    vi.stubEnv("EMAIL_PROVIDER", "");
    vi.stubEnv("MAILPIT_URL", "");
    vi.stubEnv("AUTH_EMAIL_FROM", "");
    fetchMock = vi.fn<typeof fetch>().mockImplementation(async (input) =>
      String(input).endsWith("/.well-known/jwks.json") ? Response.json(signer.jwks) : Response.json({ ID: "mp_1" }),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  function signedRequest(payload: unknown) {
    const body = JSON.stringify(payload);
    return new Request("http://localhost/api/webhooks/neon-auth", {
      method: "POST",
      body,
      headers: signer.signedHeaders(body, Date.now()),
    });
  }

  it("emails a signed sign-up code to the local Mailpit", async () => {
    const { POST } = await import("@/app/api/webhooks/neon-auth/route");

    const response = await POST(
      signedRequest({
        event_id: "evt_1",
        event_type: "send.otp",
        user: { email: "dana@example.com" },
        event_data: { otp_code: "123456", otp_type: "email-verification" },
      }),
    );

    expect(response.status).toBe(200);
    expect(fetchMock.mock.calls[0][0]).toBe(`${AUTH_URL}/.well-known/jwks.json`);
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("http://localhost:8025/api/v1/send");
    const body = JSON.parse(String(init?.body));
    expect(body.From).toEqual({ Name: "Meda", Email: "onboarding@resend.dev" });
    expect(body.To).toEqual([{ Email: "dana@example.com" }]);
    expect(body.Subject).toBe("123456 is your Meda confirmation code");
  });

  it("refuses an unsigned request", async () => {
    const { POST } = await import("@/app/api/webhooks/neon-auth/route");
    const response = await POST(
      new Request("http://localhost/api/webhooks/neon-auth", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(401);
  });
});
