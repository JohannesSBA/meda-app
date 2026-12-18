import { describe, expect, it } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import {
  isExpectedAuthError,
  isExpectedCodeError,
  maskEmail,
  messageForAuthError,
  messageForCodeError,
  parseCode,
  parseEmailOnly,
  parseResetPassword,
  parseSignIn,
  parseSignUp,
} from "@/lib/auth/forms";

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

describe("parseCode", () => {
  it("accepts 6 digits, also when pasted with spaces or a dash", () => {
    expect(parseCode(form({ code: "123456" }))).toEqual({ ok: true, input: { otp: "123456" } });
    expect(parseCode(form({ code: " 123 456 " }))).toEqual({ ok: true, input: { otp: "123456" } });
    expect(parseCode(form({ code: "123-456" }))).toEqual({ ok: true, input: { otp: "123456" } });
  });

  it("rejects anything else", () => {
    for (const code of ["", "12345", "1234567", "12a456"]) {
      expect(parseCode(form({ code }))).toEqual({ ok: false, error: errors.codeInvalid });
    }
  });
});

describe("parseEmailOnly", () => {
  it("normalizes the email", () => {
    expect(parseEmailOnly(form({ email: " A@B.et " }))).toEqual({ ok: true, input: { email: "a@b.et" } });
  });

  it("rejects a mistyped email", () => {
    expect(parseEmailOnly(form({ email: "a.b.et" }))).toEqual({ ok: false, error: errors.emailInvalid });
  });
});

describe("parseResetPassword", () => {
  it("returns the code and the new password", () => {
    expect(parseResetPassword(form({ code: "123456", password: "new-password" }))).toEqual({
      ok: true,
      input: { otp: "123456", password: "new-password" },
    });
  });

  it("checks the code first, then the password rules", () => {
    expect(parseResetPassword(form({ code: "1", password: "new-password" }))).toEqual({
      ok: false,
      error: errors.codeInvalid,
    });
    expect(parseResetPassword(form({ code: "123456", password: "short" }))).toEqual({
      ok: false,
      error: errors.passwordTooShort,
    });
    expect(parseResetPassword(form({ code: "123456", password: "x".repeat(129) }))).toEqual({
      ok: false,
      error: errors.passwordTooLong,
    });
  });
});

describe("maskEmail", () => {
  it("hides most of the name but keeps the domain", () => {
    expect(maskEmail("abebe@example.com")).toBe("ab•••@example.com");
    expect(maskEmail("a@example.com")).toBe("a•••@example.com");
  });

  it("falls back to plain words for something that isn't an email", () => {
    expect(maskEmail("nonsense")).toBe(AUTH_COPY.fields.emailFallback);
  });
});

describe("code errors", () => {
  it("treats a wrong code and too many tries as the person's to fix", () => {
    expect(messageForCodeError("validation_failed")).toBe(errors.codeWrong);
    expect(messageForCodeError("feature_not_supported")).toBe(errors.codeWrong);
    expect(isExpectedCodeError("validation_failed")).toBe(true);
  });

  it("falls back to the general messages", () => {
    expect(messageForCodeError("over_request_rate_limit")).toBe(errors.tooManyTries);
    expect(messageForCodeError("NETWORK_TIMEOUT")).toBe(errors.unreachable);
  });
});

describe("isExpectedAuthError", () => {
  it("knows the mistakes people make", () => {
    expect(isExpectedAuthError("invalid_credentials")).toBe(true);
    expect(isExpectedAuthError("over_request_rate_limit")).toBe(true);
  });

  it("flags what nobody can fix by retyping", () => {
    expect(isExpectedAuthError(undefined)).toBe(false);
    expect(isExpectedAuthError("something_new")).toBe(false);
  });
});
