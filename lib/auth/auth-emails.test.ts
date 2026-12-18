import { describe, expect, it } from "vitest";
import { asAuthEmailEvent, buildAuthEmail } from "@/lib/auth/auth-emails";

const now = new Date("2026-12-18T12:00:00Z");
const expires_at = "2026-12-18T12:05:00Z";

function otp(otp_type: string, extra: Record<string, string> = {}) {
  return {
    event_type: "send.otp" as const,
    user: { email: "dana@example.com" },
    event_data: { otp_code: "482913", otp_type, expires_at, ...extra },
  };
}

describe("buildAuthEmail", () => {
  it("emails a sign-up confirmation code with the code in the subject", () => {
    const email = buildAuthEmail(otp("email-verification"), now);
    expect(email).toMatchObject({
      to: "dana@example.com",
      subject: "482913 is your Meda confirmation code",
    });
    expect(email?.text).toBe(
      [
        "Enter this code to confirm your email and finish setting up your Meda account:",
        "",
        "482913",
        "",
        "It expires in 5 minutes.",
        "If you didn't ask for this, you can ignore this email.",
      ].join("\n"),
    );
    expect(email?.html).toContain("482913");
  });

  it("emails a password reset code", () => {
    expect(buildAuthEmail(otp("forget-password"), now)?.subject).toBe("482913 is your Meda password reset code");
  });

  it("emails a reset link, escaping it in the HTML", () => {
    const email = buildAuthEmail(
      {
        event_type: "send.magic_link",
        user: { email: "dana@example.com" },
        event_data: { link_type: "forget-password", link_url: "https://auth.example/reset?token=a&b=<x>", expires_at },
      },
      now,
    );
    expect(email?.subject).toBe("Reset your Meda password");
    expect(email?.text).toContain("https://auth.example/reset?token=a&b=<x>");
    expect(email?.html).toContain('href="https://auth.example/reset?token=a&#38;b=&#60;x&#62;"');
    expect(email?.html).not.toContain("<x>");
  });

  it("refuses a link that isn't http(s)", () => {
    expect(() =>
      buildAuthEmail({
        event_type: "send.magic_link",
        user: { email: "dana@example.com" },
        event_data: { link_type: "sign-in", link_url: "javascript:alert(1)" },
      }),
    ).toThrow(/http/);
  });

  it("doesn't email SMS codes, and throws on a type it has no words for", () => {
    expect(buildAuthEmail(otp("phone-number", { delivery_preference: "sms" }), now)).toBeNull();
    expect(() => buildAuthEmail(otp("brand-new-type"), now)).toThrow(/brand-new-type/);
  });

  it("leaves out the expiry when there is none", () => {
    const event = otp("sign-in");
    delete (event.event_data as { expires_at?: string }).expires_at;
    expect(buildAuthEmail(event, now)?.text).not.toContain("expires");
  });
});

describe("asAuthEmailEvent", () => {
  it("returns email events and null for other events", () => {
    expect(asAuthEmailEvent(otp("sign-in"))).toMatchObject({ event_type: "send.otp" });
    expect(asAuthEmailEvent({ event_type: "user.created", user: { email: "a@b.c" } })).toBeNull();
    expect(asAuthEmailEvent(null)).toBeNull();
  });

  it("throws on an email event without the fields it needs", () => {
    expect(() => asAuthEmailEvent({ event_type: "send.otp", user: {}, event_data: {} })).toThrow(/user email/);
    expect(() =>
      asAuthEmailEvent({ event_type: "send.otp", user: { email: "a@b.c" }, event_data: { otp_type: "sign-in" } }),
    ).toThrow(/no code/);
    expect(() =>
      asAuthEmailEvent({ event_type: "send.magic_link", user: { email: "a@b.c" }, event_data: {} }),
    ).toThrow(/no link/);
  });
});
