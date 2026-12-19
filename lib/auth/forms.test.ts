import { describe, expect, it } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import {
  isExpectedAuthError,
  isExpectedCodeError,
  maskEmail,
  isBannedError,
  messageForAuthError,
  messageForCodeError,
  parseChangePassword,
  parseCode,
  parseDeleteAccount,
  parseName,
  parseEmailOnly,
  parseResetPassword,
  parseSignIn,
  parseSignUp,
} from "@/lib/auth/forms";

const errors = AUTH_COPY.en.errors;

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
    expect(maskEmail("nonsense")).toBe(AUTH_COPY.en.fields.emailFallback);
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

describe("account settings forms", () => {
  it("tidies a name and refuses an empty or very long one", () => {
    expect(parseName(form({ name: "  Abebe   Bikila " }))).toEqual({ ok: true, input: { name: "Abebe Bikila" } });
    expect(parseName(form({ name: "  " }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.nameRequired });
    expect(parseName(form({ name: "a".repeat(81) }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.nameTooLong });
  });

  it("needs the current password and a different, valid new one", () => {
    expect(parseChangePassword(form({ currentPassword: "old-secret", newPassword: "new-secret" }))).toEqual({
      ok: true,
      input: { currentPassword: "old-secret", newPassword: "new-secret" },
    });
    expect(parseChangePassword(form({ newPassword: "new-secret" }))).toEqual({
      ok: false,
      error: AUTH_COPY.en.errors.currentPasswordRequired,
    });
    expect(parseChangePassword(form({ currentPassword: "old-secret", newPassword: "short" }))).toEqual({
      ok: false,
      error: AUTH_COPY.en.errors.passwordTooShort,
    });
    expect(parseChangePassword(form({ currentPassword: "same-secret", newPassword: "same-secret" }))).toEqual({
      ok: false,
      error: AUTH_COPY.en.errors.passwordUnchanged,
    });
  });

  it("deletes only with the box ticked and a password", () => {
    expect(parseDeleteAccount(form({ confirm: "yes", password: "secret" }))).toEqual({ ok: true, input: { password: "secret" } });
    expect(parseDeleteAccount(form({ password: "secret" }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.confirmDelete });
    expect(parseDeleteAccount(form({ confirm: "yes" }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.passwordRequired });
  });
});

describe("in Amharic", () => {
  const am = AUTH_COPY.am;

  it("explains form mistakes in Amharic", () => {
    expect(parseSignIn(form({ email: "abebe" }), "am")).toEqual({ ok: false, error: am.errors.emailInvalid });
    expect(parseSignUp(form({ name: "Abebe", email: "a@example.com", password: "short" }), "am")).toEqual({ ok: false, error: am.errors.passwordTooShort });
    expect(parseCode(form({ code: "12" }), "am")).toEqual({ ok: false, error: am.errors.codeInvalid });
    expect(parseName(form({ name: " " }), "am")).toEqual({ ok: false, error: am.errors.nameRequired });
  });

  it("explains auth service errors in Amharic", () => {
    expect(messageForAuthError("invalid_credentials", "am")).toBe(am.errors.wrongCredentials);
    expect(messageForCodeError("validation_failed", "am")).toBe(am.errors.codeWrong);
    expect(maskEmail("nobody", "am")).toBe(am.fields.emailFallback);
  });
});

describe("isBannedError (issue #80)", () => {
  it("spots Better Auth's banned refusal, by code or by Neon's normalized 403 and message", () => {
    expect(isBannedError({ code: "BANNED_USER", status: 403 })).toBe(true);
    expect(isBannedError({ code: "feature_not_supported", status: 403, message: "You have been banned from this application" })).toBe(true);
    expect(isBannedError({ code: "invalid_credentials", status: 401, message: "Invalid email or password" })).toBe(false);
    expect(isBannedError({ status: 403, message: "Forbidden" })).toBe(false);
    expect(isBannedError(null)).toBe(false);
  });
});
