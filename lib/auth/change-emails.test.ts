// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const send = vi.fn();
const appEmailSender = vi.fn();
const reportError = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/app-url", () => ({ appUrl: (path: string) => `https://meda.example${path}` }));
vi.mock("@/lib/auth/server", () => ({ FORGOT_PASSWORD_PATH: "/auth/forgot-password" }));
vi.mock("@/lib/email/app-sender", () => ({ appEmailSender }));
vi.mock("@/lib/errors", () => ({ reportError }));
const recordAccountEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/security-log/service", () => ({ recordAccountEvent }));

const { tellAboutAccountChange } = await import("@/lib/auth/change-emails");
const user = { id: "me", email: "abebe@example.com" };

beforeEach(() => {
  vi.clearAllMocks();
  appEmailSender.mockReturnValue(send);
  send.mockResolvedValue({ id: "email-1" });
});

describe("emails about a changed account (MED-45)", () => {
  it.each([
    ["password", "Your Meda password was changed"],
    ["bank-added", "A bank account was added to your Meda account"],
    ["bank-replaced", "The bank account on your Meda account was changed"],
  ] as const)("tells the person about %s and what to do if it wasn't them", async (change, subject) => {
    await tellAboutAccountChange(user, change);
    expect(recordAccountEvent).toHaveBeenCalledExactlyOnceWith(change, { userId: "me" });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: "abebe@example.com", subject, text: expect.stringContaining("https://meda.example/auth/forgot-password") }));
    expect(send.mock.calls[0][0].text).toContain("https://meda.example/contact");
  });

  it("says how long money waits after a bank change", async () => {
    await tellAboutAccountChange(user, "bank-replaced");
    expect(send.mock.calls[0][0].text).toContain("sends nothing to the new account for 72 hours");
  });

  it("does nothing while email is off, and reports a failed send without throwing", async () => {
    appEmailSender.mockReturnValue(undefined);
    await tellAboutAccountChange(user, "password");
    expect(send).not.toHaveBeenCalled();
    appEmailSender.mockReturnValue(send);
    send.mockRejectedValue(new Error("Resend is down"));
    await tellAboutAccountChange(user, "password");
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), { operation: "auth.account_change_email", userId: "me", details: { change: "password" } });
  });
});
