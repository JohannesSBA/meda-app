// @vitest-environment node
import { describe, expect, it } from "vitest";
import { buildCodeEmail } from "@/lib/auth/emails";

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
