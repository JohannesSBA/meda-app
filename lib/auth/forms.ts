import { AUTH_COPY } from "@/lib/auth/copy";

/** Password rules match Better Auth's defaults, so we reject bad input before the network call. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

const errors = AUTH_COPY.errors;

export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { name: string };

/** What a sign-in or sign-up form shows after a failed submit. */
export type AuthFormState = {
  error: string;
  /** Echoed back so the form keeps what the person typed (never the password). */
  values: { name?: string; email?: string };
} | null;

type Parsed<T> = { ok: true; input: T } | { ok: false; error: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

// Deliberately loose: the auth service does the real check. This catches typos like a missing @.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmail(formData: FormData): Parsed<string> {
  const email = text(formData, "email").trim().toLowerCase();
  return EMAIL_SHAPE.test(email) ? { ok: true, input: email } : { ok: false, error: errors.emailInvalid };
}

export function parseSignIn(formData: FormData): Parsed<SignInInput> {
  const email = parseEmail(formData);
  if (!email.ok) return email;
  const password = text(formData, "password");
  if (!password) return { ok: false, error: errors.passwordRequired };
  return { ok: true, input: { email: email.input, password } };
}

/** Length of the one-time codes Neon Auth emails for verification and password resets. */
export const CODE_LENGTH = 6;

export type CodeInput = { otp: string };
export type ResetPasswordInput = CodeInput & { password: string };

/** Accepts the code with stray spaces or dashes, as people often paste it. */
export function parseCode(formData: FormData): Parsed<CodeInput> {
  const otp = text(formData, "code").replace(/[\s-]/g, "");
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(otp)
    ? { ok: true, input: { otp } }
    : { ok: false, error: errors.codeInvalid };
}

export function parseEmailOnly(formData: FormData): Parsed<{ email: string }> {
  const email = parseEmail(formData);
  return email.ok ? { ok: true, input: { email: email.input } } : email;
}

function checkPassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return errors.passwordTooShort;
  if (password.length > PASSWORD_MAX_LENGTH) return errors.passwordTooLong;
  return null;
}

export function parseResetPassword(formData: FormData): Parsed<ResetPasswordInput> {
  const code = parseCode(formData);
  if (!code.ok) return code;
  const password = text(formData, "password");
  const problem = checkPassword(password);
  if (problem) return { ok: false, error: problem };
  return { ok: true, input: { otp: code.input.otp, password } };
}

export type NameInput = { name: string };
export type ChangePasswordInput = { currentPassword: string; newPassword: string };
export type DeleteAccountInput = { password: string };

/** Longest name we accept; long enough for full Ethiopian names with a grandfather's name. */
export const NAME_MAX_LENGTH = 80;

export function parseName(formData: FormData): Parsed<NameInput> {
  const name = text(formData, "name").replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: errors.nameRequired };
  if (name.length > NAME_MAX_LENGTH) return { ok: false, error: errors.nameTooLong };
  return { ok: true, input: { name } };
}

export function parseChangePassword(formData: FormData): Parsed<ChangePasswordInput> {
  const currentPassword = text(formData, "currentPassword");
  if (!currentPassword) return { ok: false, error: errors.currentPasswordRequired };
  const newPassword = text(formData, "newPassword");
  const problem = checkPassword(newPassword);
  if (problem) return { ok: false, error: problem };
  if (newPassword === currentPassword) return { ok: false, error: errors.passwordUnchanged };
  return { ok: true, input: { currentPassword, newPassword } };
}

/** Deleting needs the password and a ticked box saying the person understands it can't be undone. */
export function parseDeleteAccount(formData: FormData): Parsed<DeleteAccountInput> {
  if (formData.get("confirm") !== "yes") return { ok: false, error: errors.confirmDelete };
  const password = text(formData, "password");
  if (!password) return { ok: false, error: errors.passwordRequired };
  return { ok: true, input: { password } };
}

/** "abebe@example.com" → "ab•••@example.com", so a screen can name the address without spelling it out. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return AUTH_COPY.fields.emailFallback;
  const name = email.slice(0, at);
  return `${name.slice(0, Math.min(2, name.length))}•••${email.slice(at)}`;
}

export function parseSignUp(formData: FormData): Parsed<SignUpInput> {
  const name = text(formData, "name").trim();
  if (!name) return { ok: false, error: errors.nameRequired };
  const email = parseEmail(formData);
  if (!email.ok) return email;
  const password = text(formData, "password");
  const problem = checkPassword(password);
  if (problem) return { ok: false, error: problem };
  return { ok: true, input: { name, email: email.input, password } };
}

/**
 * Turns a Neon Auth error code into words a person can act on. The server SDK
 * normalizes Better Auth's codes (INVALID_EMAIL_OR_PASSWORD, USER_ALREADY_EXISTS, ...)
 * to these snake_case ones; network failures keep their NETWORK_* codes.
 */
export function messageForAuthError(code: string | undefined): string {
  switch (code) {
    case "invalid_credentials":
      return errors.wrongCredentials;
    case "email_address_invalid":
      return errors.emailInvalid;
    case "user_already_exists":
    case "email_exists":
      return errors.emailTaken;
    case "weak_password":
      return errors.weakPassword;
    case "over_request_rate_limit":
      return errors.tooManyTries;
    default:
      return code?.startsWith("NETWORK_") ? errors.unreachable : errors.unknown;
  }
}

/** Codes a person causes and can fix themselves. Anything else is our problem and gets reported. */
const EXPECTED_AUTH_ERRORS: ReadonlySet<string> = new Set([
  "invalid_credentials",
  "email_address_invalid",
  "user_already_exists",
  "email_exists",
  "weak_password",
  "over_request_rate_limit",
  "email_not_confirmed",
]);

export function isExpectedAuthError(code: string | undefined): boolean {
  return code !== undefined && EXPECTED_AUTH_ERRORS.has(code);
}

/*
 * Better Auth reports a wrong or expired code as a bare 400 ("Invalid OTP", "OTP expired") and
 * too many attempts as a 403. Neon's normalizer has no code for those, so they arrive as
 * validation_failed and feature_not_supported. Only while checking a code do they mean "wrong code".
 */
const WRONG_CODE_ERRORS: ReadonlySet<string> = new Set(["validation_failed", "feature_not_supported"]);

/** Like messageForAuthError, for calls that check an emailed code. */
export function messageForCodeError(code: string | undefined): string {
  return code !== undefined && WRONG_CODE_ERRORS.has(code) ? errors.codeWrong : messageForAuthError(code);
}

export function isExpectedCodeError(code: string | undefined): boolean {
  return (code !== undefined && WRONG_CODE_ERRORS.has(code)) || isExpectedAuthError(code);
}
