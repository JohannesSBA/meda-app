import { describe, expect, it } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import { messageForAuthError, parseSignIn, parseSignUp } from "@/lib/auth/forms";

const errors = AUTH_COPY.errors;

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

describe("parseSignIn", () => {
  it("normalizes the email and keeps the password as typed", () => {
    expect(parseSignIn(form({ email: "  Abebe@Example.COM ", password: " secret " }))).toEqual({
      ok: true,
      input: { email: "abebe@example.com", password: " secret " },
    });
  });

  it("rejects an email without an @ or domain", () => {
    expect(parseSignIn(form({ email: "abebe", password: "x" }))).toEqual({ ok: false, error: errors.emailInvalid });
    expect(parseSignIn(form({ email: "abebe@example", password: "x" }))).toEqual({
      ok: false,
      error: errors.emailInvalid,
    });
  });

  it("asks for a password", () => {
    expect(parseSignIn(form({ email: "a@b.et" }))).toEqual({ ok: false, error: errors.passwordRequired });
  });
});

describe("parseSignUp", () => {
  const valid = { name: " Abebe Bikila ", email: "abebe@example.com", password: "marathon" };

  it("accepts a name, email and an 8-character password", () => {
    expect(parseSignUp(form(valid))).toEqual({
      ok: true,
      input: { name: "Abebe Bikila", email: "abebe@example.com", password: "marathon" },
    });
  });

  it("checks fields in the order they appear on the form", () => {
    expect(parseSignUp(form({ ...valid, name: "  ", email: "bad" }))).toEqual({
      ok: false,
      error: errors.nameRequired,
    });
    expect(parseSignUp(form({ ...valid, email: "bad", password: "x" }))).toEqual({
      ok: false,
      error: errors.emailInvalid,
    });
  });

  it("enforces password length limits", () => {
    expect(parseSignUp(form({ ...valid, password: "7chars!" }))).toEqual({
      ok: false,
      error: errors.passwordTooShort,
    });
    expect(parseSignUp(form({ ...valid, password: "x".repeat(129) }))).toEqual({
      ok: false,
      error: errors.passwordTooLong,
    });
    expect(parseSignUp(form({ ...valid, password: "x".repeat(128) })).ok).toBe(true);
  });
});

describe("messageForAuthError", () => {
  it.each([
    ["invalid_credentials", errors.wrongCredentials],
    ["email_address_invalid", errors.emailInvalid],
    ["user_already_exists", errors.emailTaken],
    ["email_exists", errors.emailTaken],
    ["weak_password", errors.weakPassword],
    ["over_request_rate_limit", errors.tooManyTries],
    ["NETWORK_TIMEOUT", errors.unreachable],
    ["NETWORK_DNS", errors.unreachable],
    ["INTERNAL_ERROR", errors.unknown],
    [undefined, errors.unknown],
  ])("maps %s to a message a person can act on", (code, message) => {
    expect(messageForAuthError(code)).toBe(message);
  });
});
