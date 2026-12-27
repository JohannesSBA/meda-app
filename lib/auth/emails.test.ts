// @vitest-environment node
import { describe, expect, it } from "vitest";
import { accountChangeEmail, buildCodeEmail } from "@/lib/auth/emails";

describe("buildCodeEmail", () => {
  it.each([
    ["email-verification", "123456 is your Meda confirmation code", "confirm your email"],
    ["forget-password", "123456 is your Meda password reset code", "reset your Meda password"],
  ] as const)("says what a %s code is for and how long it works", (purpose, subject, words) => {
    const email = buildCodeEmail({ email: "abebe@example.com", code: "123456", purpose });
    expect(email).toMatchObject({ to: "abebe@example.com", subject });
    for (const body of [email.text, email.html]) {
      expect(body).toContain("123456");
      expect(body).toContain(words);
      expect(body).toContain("It expires in 5 minutes.");
    }
  });
});

describe("accountChangeEmail (MED-69)", () => {
  const links = { resetLink: "https://meda.example/auth/forgot-password", contactLink: "https://meda.example/contact" };

  it.each(["password", "second-step-on", "second-step-off", "bank-added", "bank-replaced"] as const)("says what to do when %s wasn't them, and shows no account number", (change) => {
    const { subject, text, html } = accountChangeEmail({ to: "abebe@example.com", change, ...links });
    expect(text.startsWith(subject)).toBe(true);
    expect(text).toContain("If this was you, there's nothing to do.");
    expect(text).toContain(`Set a new password: ${links.resetLink}`);
    expect(text).toContain(links.contactLink);
    // Nothing that looks like part of an account number, except the logo's file name and the styles.
    expect(text.replace(/https?:\S+/g, "")).not.toMatch(/\d{4,}/);
    expect(html?.replace(/<[^>]*>/g, "").replace(/@media[^]*?\n\}/, "")).not.toMatch(/\d{4,}/);
  });
});
