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

const { buildCodeEmail, emailCode } = await import("@/lib/auth/code-emails");
const code = { email: "abebe@example.com", code: "123456" };

beforeEach(() => {
  vi.clearAllMocks();
  createEmailSender.mockReturnValue(send);
});

describe("buildCodeEmail", () => {
  it.each([
    ["email-verification", "123456 is your Meda confirmation code", "confirm your email"],
    ["forget-password", "123456 is your Meda password reset code", "reset your Meda password"],
  ] as const)("says what a %s code is for and how long it works", (purpose, subject, words) => {
    const email = buildCodeEmail({ ...code, purpose });
    expect(email).toMatchObject({ to: "abebe@example.com", subject });
    for (const body of [email.text, email.html]) {
      expect(body).toContain("123456");
      expect(body).toContain(words);
      expect(body).toContain("It expires in 5 minutes.");
    }
  });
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
