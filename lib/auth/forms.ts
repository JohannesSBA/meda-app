import { AUTH_COPY } from "@/lib/auth/copy";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";
import { tooManyTriesMessage } from "@/lib/limits/answer";

/** Password rules, checked here for a clear message and again by Better Auth. */
export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;

export type SignInInput = { email: string; password: string };
export type SignUpInput = SignInInput & { name: string };

/** What a sign-in or sign-up form shows after a failed submit. */
export type AuthFormState = {
  error: string;
  /** The input the error is about, when it is about one: it shows beside that field, not in a toast. */
  field?: string;
  /** Echoed back so the form keeps what the person typed (never the password). */
  values: { name?: string; email?: string };
} | null;

/** A refusal names the input it is about (`field`, its `name`), so the form can show it beside that field. */
type Parsed<T> = { ok: true; input: T } | { ok: false; error: string; field: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

// Deliberately loose: Better Auth does the real check. This catches typos like a missing @.
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseEmail(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<string> {
  const errors = AUTH_COPY[locale].errors;
  const email = text(formData, "email").trim().toLowerCase();
  return EMAIL_SHAPE.test(email) ? { ok: true, input: email } : { ok: false, error: errors.emailInvalid, field: "email" };
}

export function parseSignIn(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<SignInInput> {
  const errors = AUTH_COPY[locale].errors;
  const email = parseEmail(formData, locale);
  if (!email.ok) return email;
  const password = text(formData, "password");
  if (!password) return { ok: false, error: errors.passwordRequired, field: "password" };
  return { ok: true, input: { email: email.input, password } };
}

/** Length of the one-time codes we email for verification and password resets. */
export const CODE_LENGTH = 6;

export type CodeInput = { otp: string };
export type ResetPasswordInput = CodeInput & { password: string };

/** Accepts the code with stray spaces or dashes, as people often paste it. */
export function parseCode(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<CodeInput> {
  const errors = AUTH_COPY[locale].errors;
  const otp = text(formData, "code").replace(/[\s-]/g, "");
  return new RegExp(`^\\d{${CODE_LENGTH}}$`).test(otp)
    ? { ok: true, input: { otp } }
    : { ok: false, error: errors.codeInvalid, field: "code" };
}

export function parseEmailOnly(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<{ email: string }> {
  const email = parseEmail(formData, locale);
  return email.ok ? { ok: true, input: { email: email.input } } : email;
}

function checkPassword(password: string, locale: Locale = DEFAULT_LOCALE): string | null {
  const errors = AUTH_COPY[locale].errors;
  if (password.length < PASSWORD_MIN_LENGTH) return errors.passwordTooShort;
  if (password.length > PASSWORD_MAX_LENGTH) return errors.passwordTooLong;
  return null;
}

export function parseResetPassword(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<ResetPasswordInput> {
  const code = parseCode(formData, locale);
  if (!code.ok) return code;
  const password = text(formData, "password");
  const problem = checkPassword(password, locale);
  if (problem) return { ok: false, error: problem, field: "password" };
  return { ok: true, input: { otp: code.input.otp, password } };
}

export type NameInput = { name: string };
export type ChangePasswordInput = { currentPassword: string; newPassword: string };
export type DeleteAccountInput = { password: string };

/** Longest name we accept; long enough for full Ethiopian names with a grandfather's name. */
export const NAME_MAX_LENGTH = 80;

export function parseName(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<NameInput> {
  const errors = AUTH_COPY[locale].errors;
  const name = text(formData, "name").replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, error: errors.nameRequired, field: "name" };
  if (name.length > NAME_MAX_LENGTH) return { ok: false, error: errors.nameTooLong, field: "name" };
  return { ok: true, input: { name } };
}

export function parseChangePassword(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<ChangePasswordInput> {
  const errors = AUTH_COPY[locale].errors;
  const currentPassword = text(formData, "currentPassword");
  if (!currentPassword) return { ok: false, error: errors.currentPasswordRequired, field: "currentPassword" };
  const newPassword = text(formData, "newPassword");
  const problem = checkPassword(newPassword, locale);
  if (problem) return { ok: false, error: problem, field: "newPassword" };
  if (newPassword === currentPassword) return { ok: false, error: errors.passwordUnchanged, field: "newPassword" };
  return { ok: true, input: { currentPassword, newPassword } };
}

/** Deleting needs the password and a ticked box saying the person understands it can't be undone. */
export function parseDeleteAccount(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<DeleteAccountInput> {
  const errors = AUTH_COPY[locale].errors;
  if (formData.get("confirm") !== "yes") return { ok: false, error: errors.confirmDelete, field: "confirm" };
  const password = text(formData, "password");
  if (!password) return { ok: false, error: errors.passwordRequired, field: "password" };
  return { ok: true, input: { password } };
}

/** "abebe@example.com" → "ab•••@example.com", so a screen can name the address without spelling it out. */
export function maskEmail(email: string, locale: Locale = DEFAULT_LOCALE): string {
  const at = email.lastIndexOf("@");
  if (at < 1) return AUTH_COPY[locale].fields.emailFallback;
  const name = email.slice(0, at);
  return `${name.slice(0, Math.min(2, name.length))}•••${email.slice(at)}`;
}

export function parseSignUp(formData: FormData, locale: Locale = DEFAULT_LOCALE): Parsed<SignUpInput> {
  const errors = AUTH_COPY[locale].errors;
  const name = text(formData, "name").trim();
  if (!name) return { ok: false, error: errors.nameRequired, field: "name" };
  const email = parseEmail(formData, locale);
  if (!email.ok) return email;
  const password = text(formData, "password");
  const problem = checkPassword(password, locale);
  if (problem) return { ok: false, error: problem, field: "password" };
  return { ok: true, input: { name, email: email.input, password } };
}

/** The parts of a refused call that pick its words (lib/auth/call.ts). */
type AuthRefusal = { code?: string; waitMinutes?: number };

type AuthErrorWord = Exclude<keyof (typeof AUTH_COPY)[Locale]["errors"], "passwordTooShortFor">;

/** Better Auth's codes for what a person caused and can fix. Any other code is our problem and gets reported. */
const EXPECTED_ERRORS: ReadonlyMap<string, AuthErrorWord> = new Map([
  ["INVALID_EMAIL_OR_PASSWORD", "wrongCredentials"],
  ["INVALID_EMAIL", "emailInvalid"],
  ["PASSWORD_TOO_SHORT", "passwordTooShort"],
  ["PASSWORD_TOO_LONG", "passwordTooLong"],
  ["INVALID_PASSWORD", "wrongCurrentPassword"],
  ["BANNED_USER", "banned"],
  ["INVALID_OTP", "codeWrong"],
  ["OTP_EXPIRED", "codeWrong"],
  ["TOO_MANY_ATTEMPTS", "codeWrong"],
  ["INVALID_CODE", "secondStepWrong"],
  ["INVALID_BACKUP_CODE", "secondStepWrong"],
  ["INVALID_TWO_FACTOR_COOKIE", "secondStepOver"],
  ["TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE", "secondStepOver"],
  ["SECOND_STEP_NEEDED", "secondStepOver"],
  ["ACCOUNT_TEMPORARILY_LOCKED", "secondStepLocked"],
]);

/** Words a person can act on for a refused sign-in or account call. */
export function messageForAuthError({ code, waitMinutes }: AuthRefusal, locale: Locale = DEFAULT_LOCALE): string {
  if (waitMinutes) return tooManyTriesMessage(waitMinutes, locale);
  return AUTH_COPY[locale].errors[EXPECTED_ERRORS.get(code ?? "") ?? "unknown"];
}

export function isExpectedAuthError({ code, waitMinutes }: AuthRefusal): boolean {
  return waitMinutes !== undefined || EXPECTED_ERRORS.has(code ?? "");
}
