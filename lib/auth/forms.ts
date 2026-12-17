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

export function parseSignUp(formData: FormData): Parsed<SignUpInput> {
  const name = text(formData, "name").trim();
  if (!name) return { ok: false, error: errors.nameRequired };
  const email = parseEmail(formData);
  if (!email.ok) return email;
  const password = text(formData, "password");
  if (password.length < PASSWORD_MIN_LENGTH) return { ok: false, error: errors.passwordTooShort };
  if (password.length > PASSWORD_MAX_LENGTH) return { ok: false, error: errors.passwordTooLong };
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
