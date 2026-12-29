// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.hoisted(() => vi.fn());
const createEmailSender = vi.hoisted(() => vi.fn());
const reportError = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("@/lib/email/email-provider", () => ({ createEmailSender, readEmailProvider: () => "mailpit" }));
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { withErrorReporting: createWithErrorReporting(reportError) };
});

const { emailCode } = await import("@/lib/auth/code-emails");
const code = { email: "abebe@example.com", code: "123456" };

beforeEach(() => {
  vi.clearAllMocks();
  createEmailSender.mockReturnValue(send);
});

describe("emailCode", () => {
  it("sends from AUTH_EMAIL_FROM", async () => {
    vi.stubEnv("AUTH_EMAIL_FROM", "Meda <login@meda.example>");
    await emailCode({ ...code, purpose: "email-verification" });
    expect(createEmailSender).toHaveBeenCalledWith("mailpit", { from: "Meda <login@meda.example>" });
    expect(send).toHaveBeenCalledOnce();
  });

  it("reports a failed email, or email being off, without the code or the address", async () => {
    send.mockRejectedValueOnce(new Error("Mailpit is down"));
    await expect(emailCode({ ...code, purpose: "forget-password" })).rejects.toThrow("Mailpit is down");
    createEmailSender.mockReturnValue(undefined);
    await expect(emailCode({ ...code, purpose: "forget-password" })).rejects.toThrow("Email is turned off");
    expect(reportError).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(reportError.mock.calls)).not.toMatch(/123456|abebe/);
  });
});
