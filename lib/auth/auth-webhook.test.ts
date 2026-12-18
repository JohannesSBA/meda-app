// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createAuthWebhookHandler } from "@/lib/auth/auth-webhook";
import { WebhookVerificationError } from "@/lib/auth/webhook-signature";
import type { EmailSender } from "@/lib/email/send-email";
import { createLogger, type LogEntry } from "@/lib/errors/logger";

const otpEvent = {
  event_id: "evt_1",
  event_type: "send.otp",
  user: { email: "dana@example.com" },
  event_data: { otp_code: "482913", otp_type: "forget-password" },
};

function setup(
  options: { verify?: (raw: string, headers: Headers) => Promise<unknown>; send?: EmailSender | undefined } = {},
) {
  const verify = options.verify ?? (async (raw: string) => JSON.parse(raw) as unknown);
  // `send: undefined` means email is off, so only a missing key gets the default.
  const send = "send" in options ? options.send : vi.fn<EmailSender>().mockResolvedValue({ id: "msg_1" });
  const logs: LogEntry[] = [];
  const handle = createAuthWebhookHandler({ verify, send, logger: createLogger((entry) => logs.push(entry)) });
  const post = (payload: unknown) =>
    handle(new Request("http://localhost/api/webhooks/neon-auth", { method: "POST", body: JSON.stringify(payload) }));
  return { post, send, logs };
}

describe("createAuthWebhookHandler", () => {
  it("emails a reset code and never logs the code", async () => {
    const { post, send, logs } = setup();

    const response = await post(otpEvent);

    expect(response.status).toBe(200);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: "dana@example.com", subject: "482913 is your Meda password reset code" }),
    );
    expect(logs).toContainEqual(expect.objectContaining({ event: "auth_webhook.emailed", kind: "forget-password" }));
    expect(JSON.stringify(logs)).not.toContain("482913");
  });

  it("sends one email when Neon retries the same event", async () => {
    const { post, send } = setup();
    await post(otpEvent);
    const retry = await post(otpEvent);
    expect(await retry.json()).toMatchObject({ duplicate: true });
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("answers 401 to a request that fails verification, without sending", async () => {
    const { post, send, logs } = setup({
      verify: async () => {
        throw new WebhookVerificationError("Invalid webhook signature");
      },
    });
    const response = await post(otpEvent);
    expect(response.status).toBe(401);
    expect(send).not.toHaveBeenCalled();
    expect(logs[0]).toMatchObject({ event: "auth_webhook.rejected" });
  });

  it("throws when sending fails, so the route answers 5xx and Neon retries", async () => {
    const send = vi.fn<EmailSender>().mockRejectedValueOnce(new Error("Mailpit is down"));
    const { post } = setup({ send });
    await expect(post(otpEvent)).rejects.toThrow(/Mailpit is down/);

    send.mockResolvedValueOnce({ id: "msg_2" });
    expect((await post(otpEvent)).status).toBe(200);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("throws when email is turned off", async () => {
    const { post } = setup({ send: undefined });
    await expect(post(otpEvent)).rejects.toThrow(/turned off/);
  });

  it("acknowledges events that aren't emails", async () => {
    const { post, send } = setup();
    const response = await post({ event_id: "evt_2", event_type: "user.created", user: { email: "a@b.c" } });
    expect(response.status).toBe(200);
    expect(send).not.toHaveBeenCalled();
  });
});
