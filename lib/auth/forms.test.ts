import { describe, expect, it } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import {
  isExpectedAuthError,
  maskEmail,
  messageForAuthError,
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
    expect(parseSignIn(form({ email: "abebe", password: "x" }))).toEqual({ ok: false, error: errors.emailInvalid, field: "email" });
    expect(parseSignIn(form({ email: "abebe@example", password: "x" }))).toEqual({
      ok: false,
      error: errors.emailInvalid, field: "email",
    });
  });

  it("asks for a password", () => {
    expect(parseSignIn(form({ email: "a@b.et" }))).toEqual({ ok: false, error: errors.passwordRequired, field: "password" });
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
      error: errors.nameRequired, field: "name",
    });
    expect(parseSignUp(form({ ...valid, email: "bad", password: "x" }))).toEqual({
      ok: false,
      error: errors.emailInvalid, field: "email",
    });
  });

  it("enforces password length limits", () => {
    expect(parseSignUp(form({ ...valid, password: "7chars!" }))).toEqual({
      ok: false,
      error: errors.passwordTooShort, field: "password",
    });
    expect(parseSignUp(form({ ...valid, password: "x".repeat(129) }))).toEqual({
      ok: false,
      error: errors.passwordTooLong, field: "password",
    });
    expect(parseSignUp(form({ ...valid, password: "x".repeat(128) })).ok).toBe(true);
  });
});

describe("messageForAuthError", () => {
  it.each([
    ["INVALID_EMAIL_OR_PASSWORD", errors.wrongCredentials],
    ["INVALID_EMAIL", errors.emailInvalid],
    ["PASSWORD_TOO_SHORT", errors.passwordTooShort],
    ["PASSWORD_TOO_LONG", errors.passwordTooLong],
    ["INVALID_PASSWORD", errors.wrongCurrentPassword],
    ["BANNED_USER", errors.banned],
    ["INVALID_OTP", errors.codeWrong],
    ["OTP_EXPIRED", errors.codeWrong],
    ["TOO_MANY_ATTEMPTS", errors.codeWrong],
  ])("maps %s to a message a person can act on, and doesn't report it", (code, message) => {
    expect(messageForAuthError({ code })).toBe(message);
    expect(isExpectedAuthError({ code })).toBe(true);
  });

  it("says how long to wait after too many tries", () => {
    expect(messageForAuthError({ waitMinutes: 3 })).toBe("Too many tries. Wait 3 minutes, then try again.");
    expect(isExpectedAuthError({ waitMinutes: 3 })).toBe(true);
  });

  it.each([undefined, "FAILED_TO_CREATE_USER"])("reports %s, which nobody can fix by retyping", (code) => {
    expect(messageForAuthError({ code })).toBe(errors.unknown);
    expect(isExpectedAuthError({ code })).toBe(false);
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
      expect(parseCode(form({ code }))).toEqual({ ok: false, error: errors.codeInvalid, field: "code" });
    }
  });
});

describe("parseEmailOnly", () => {
  it("normalizes the email", () => {
    expect(parseEmailOnly(form({ email: " A@B.et " }))).toEqual({ ok: true, input: { email: "a@b.et" } });
  });

  it("rejects a mistyped email", () => {
    expect(parseEmailOnly(form({ email: "a.b.et" }))).toEqual({ ok: false, error: errors.emailInvalid, field: "email" });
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
      error: errors.codeInvalid, field: "code",
    });
    expect(parseResetPassword(form({ code: "123456", password: "short" }))).toEqual({
      ok: false,
      error: errors.passwordTooShort, field: "password",
    });
    expect(parseResetPassword(form({ code: "123456", password: "x".repeat(129) }))).toEqual({
      ok: false,
      error: errors.passwordTooLong, field: "password",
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

describe("account settings forms", () => {
  it("tidies a name and refuses an empty or very long one", () => {
    expect(parseName(form({ name: "  Abebe   Bikila " }))).toEqual({ ok: true, input: { name: "Abebe Bikila" } });
    expect(parseName(form({ name: "  " }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.nameRequired, field: "name" });
    expect(parseName(form({ name: "a".repeat(81) }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.nameTooLong, field: "name" });
  });

  it("needs the current password and a different, valid new one", () => {
    expect(parseChangePassword(form({ currentPassword: "old-secret", newPassword: "new-secret" }))).toEqual({
      ok: true,
      input: { currentPassword: "old-secret", newPassword: "new-secret" },
    });
    expect(parseChangePassword(form({ newPassword: "new-secret" }))).toEqual({
      ok: false,
      error: AUTH_COPY.en.errors.currentPasswordRequired, field: "currentPassword",
    });
    expect(parseChangePassword(form({ currentPassword: "old-secret", newPassword: "short" }))).toEqual({
      ok: false,
      error: AUTH_COPY.en.errors.passwordTooShort, field: "newPassword",
    });
    expect(parseChangePassword(form({ currentPassword: "same-secret", newPassword: "same-secret" }))).toEqual({
      ok: false,
      error: AUTH_COPY.en.errors.passwordUnchanged, field: "newPassword",
    });
  });

  it("deletes only with the box ticked and a password", () => {
    expect(parseDeleteAccount(form({ confirm: "yes", password: "secret" }))).toEqual({ ok: true, input: { password: "secret" } });
    expect(parseDeleteAccount(form({ password: "secret" }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.confirmDelete, field: "confirm" });
    expect(parseDeleteAccount(form({ confirm: "yes" }))).toEqual({ ok: false, error: AUTH_COPY.en.errors.passwordRequired, field: "password" });
  });
});

describe("in Amharic", () => {
  const am = AUTH_COPY.am;

  it("explains form mistakes in Amharic", () => {
    expect(parseSignIn(form({ email: "abebe" }), "am")).toEqual({ ok: false, error: am.errors.emailInvalid, field: "email" });
    expect(parseSignUp(form({ name: "Abebe", email: "a@example.com", password: "short" }), "am")).toEqual({ ok: false, error: am.errors.passwordTooShort, field: "password" });
    expect(parseCode(form({ code: "12" }), "am")).toEqual({ ok: false, error: am.errors.codeInvalid, field: "code" });
    expect(parseName(form({ name: " " }), "am")).toEqual({ ok: false, error: am.errors.nameRequired, field: "name" });
  });

  it("explains refusals in Amharic", () => {
    expect(messageForAuthError({ code: "INVALID_EMAIL_OR_PASSWORD" }, "am")).toBe(am.errors.wrongCredentials);
    expect(messageForAuthError({ code: "INVALID_OTP" }, "am")).toBe(am.errors.codeWrong);
    expect(maskEmail("nobody", "am")).toBe(am.fields.emailFallback);
  });
});
