import { describe, expect, it, vi } from "vitest";
import { createEmailSender, DEFAULT_MAILPIT_URL, readEmailProvider } from "@/lib/email/email-provider";

describe("readEmailProvider", () => {
  it("uses the local Mailpit on a developer's machine, even with a Resend key", () => {
    expect(readEmailProvider({})).toEqual({ kind: "mailpit", url: DEFAULT_MAILPIT_URL });
    expect(readEmailProvider({ RESEND_API_KEY: "re_1", NODE_ENV: "production" })).toEqual({
      kind: "mailpit",
      url: "http://localhost:8025",
    });
  });

  it("reads Mailpit's address from MAILPIT_URL", () => {
    expect(readEmailProvider({ MAILPIT_URL: " http://127.0.0.1:9025 " })).toEqual({
      kind: "mailpit",
      url: "http://127.0.0.1:9025",
    });
  });

  it("rejects a MAILPIT_URL that is not an http(s) URL", () => {
    expect(() => readEmailProvider({ MAILPIT_URL: "localhost:8025" })).toThrow(/MAILPIT_URL/);
    expect(() => readEmailProvider({ MAILPIT_URL: "smtp://localhost:1025" })).toThrow(/MAILPIT_URL/);
  });

  it("uses Resend in production, and turns email off there without a key", () => {
    expect(readEmailProvider({ APP_ENV: "production", RESEND_API_KEY: " re_1 " })).toEqual({
      kind: "resend",
      apiKey: "re_1",
    });
    expect(readEmailProvider({ APP_ENV: "production" })).toEqual({
      kind: "disabled",
      reason: "RESEND_API_KEY is not set",
    });
  });

  it("sends nothing in tests, even with a Resend key", () => {
    expect(readEmailProvider({ APP_ENV: "test", RESEND_API_KEY: "re_1" })).toMatchObject({ kind: "disabled" });
  });

  it("lets EMAIL_PROVIDER override the choice", () => {
    expect(readEmailProvider({ EMAIL_PROVIDER: "Resend", RESEND_API_KEY: "re_1" })).toMatchObject({
      kind: "resend",
    });
    expect(readEmailProvider({ APP_ENV: "production", EMAIL_PROVIDER: "mailpit" })).toMatchObject({ kind: "mailpit" });
    expect(readEmailProvider({ EMAIL_PROVIDER: "none" })).toMatchObject({ kind: "disabled" });
  });

  it("rejects an EMAIL_PROVIDER it doesn't know", () => {
    expect(() => readEmailProvider({ EMAIL_PROVIDER: "smtp" })).toThrow(/mailpit, resend or none.*"smtp"/);
  });
});

describe("createEmailSender", () => {
  const message = { to: "ops@meda.et", subject: "S", text: "T" };

  it("builds a sender that talks to the chosen provider", async () => {
    const fetchImpl = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ ID: "mp_1" }));
    const send = createEmailSender({ kind: "mailpit", url: DEFAULT_MAILPIT_URL }, { from: "a@meda.et", fetchImpl });
    await expect(send?.(message)).resolves.toEqual({ id: "mp_1" });
    expect(fetchImpl.mock.calls[0][0]).toBe("http://localhost:8025/api/v1/send");

    fetchImpl.mockResolvedValue(Response.json({ id: "re_1" }));
    const resend = createEmailSender({ kind: "resend", apiKey: "k" }, { from: "a@meda.et", fetchImpl });
    await expect(resend?.(message)).resolves.toEqual({ id: "re_1" });
    expect(fetchImpl.mock.calls[1][0]).toBe("https://api.resend.com/emails");
  });

  it("returns no sender when email is turned off", () => {
    expect(createEmailSender({ kind: "disabled", reason: "off" }, { from: "a@meda.et" })).toBeUndefined();
  });
});
