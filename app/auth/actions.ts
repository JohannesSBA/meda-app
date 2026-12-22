"use server";

import { redirect } from "next/navigation";
import { synchronizeAuthProfile } from "@/lib/people/service";
import { AUTH_COPY } from "@/lib/auth/copy";
import {
  isBannedError,
  isExpectedAuthError,
  isExpectedCodeError,
  messageForAuthError,
  messageForCodeError,
  parseCode,
  parseEmailOnly,
  parseResetPassword,
  parseSignIn,
  parseSignUp,
  type AuthFormState,
} from "@/lib/auth/forms";
import { forgetPendingEmail, readPendingEmail, rememberPendingEmail } from "@/lib/auth/pending-email";
import { takeReturnPath } from "@/lib/auth/return-cookie";
import {
  AFTER_SIGN_IN_PATH,
  getAuth,
  PASSWORD_CHANGED_PATH,
  RESET_PASSWORD_PATH,
  SIGN_UP_PATH,
  VERIFY_EMAIL_PATH,
  FORGOT_PASSWORD_PATH,
} from "@/lib/auth/server";
import { reportError, withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";

type AuthApiError = { code?: string; status?: number; message?: string };

function typed(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

/**
 * Sends failures a person can't fix (Neon down, a code we don't recognize) to the error
 * alerts. Only the operation and Neon's code and status go out: never emails or passwords.
 */
async function reportUnexpected(operation: string, error: AuthApiError, expected: boolean): Promise<void> {
  if (expected) return;
  await reportError(new Error(`Neon Auth ${operation} failed: ${error.code ?? "no code"}`), {
    operation: `auth.${operation}`,
    details: { code: error.code, status: error.status },
  });
}

export const signInAction = withErrorReporting(
  { operation: "auth.sign_in" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const values = { email: typed(formData, "email") };
    const parsed = parseSignIn(formData, locale);
    if (!parsed.ok) return { error: parsed.error, values };

    const { error } = await getAuth().signIn.email(parsed.input);
    if (error?.code === "email_not_confirmed") {
      // Neon Auth has just emailed a fresh code (send_verification_email_on_sign_in).
      await rememberPendingEmail("verify-email", parsed.input.email);
      redirect(VERIFY_EMAIL_PATH);
    }
    if (isBannedError(error)) return { error: AUTH_COPY[locale].errors.banned, values };
    if (error) {
      await reportUnexpected("sign_in", error, isExpectedAuthError(error.code));
      return { error: messageForAuthError(error.code, locale), values };
    }

    redirect(await takeReturnPath(AFTER_SIGN_IN_PATH));
  },
);

export const signUpAction = withErrorReporting(
  { operation: "auth.sign_up" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const values = { name: typed(formData, "name"), email: typed(formData, "email") };
    const parsed = parseSignUp(formData, locale);
    if (!parsed.ok) return { error: parsed.error, values };

    const { data, error } = await getAuth().signUp.email(parsed.input);
    if (error) {
      await reportUnexpected("sign_up", error, isExpectedAuthError(error.code));
      return { error: messageForAuthError(error.code, locale), values };
    }

    if (data?.user) await synchronizeAuthProfile(data.user);

    // With verification required, Neon creates the account unconfirmed and emails a code.
    if (!data?.user?.emailVerified) {
      await rememberPendingEmail("verify-email", parsed.input.email);
      redirect(VERIFY_EMAIL_PATH);
    }
    redirect(await takeReturnPath(AFTER_SIGN_IN_PATH));
  },
);

/** Checks the emailed code; Neon signs the person in once it matches. */
export const verifyEmailAction = withErrorReporting(
  { operation: "auth.verify_email" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const email = await readPendingEmail("verify-email");
    if (!email) redirect(SIGN_UP_PATH);

    const parsed = parseCode(formData, locale);
    if (!parsed.ok) return { error: parsed.error, values: {} };

    const { error } = await getAuth().emailOtp.verifyEmail({ email, otp: parsed.input.otp });
    if (error) {
      await reportUnexpected("verify_email", error, isExpectedCodeError(error.code));
      return { error: messageForCodeError(error.code, locale), values: {} };
    }

    await forgetPendingEmail("verify-email");
    redirect(await takeReturnPath(AFTER_SIGN_IN_PATH));
  },
);

export type NoticeState = { notice: string } | { error: string } | null;

export const resendVerificationCodeAction = withErrorReporting(
  { operation: "auth.resend_verification" },
  async (): Promise<NoticeState> => {
    const locale = await getLocale();
    const email = await readPendingEmail("verify-email");
    if (!email) redirect(SIGN_UP_PATH);

    const { error } = await getAuth().emailOtp.sendVerificationOtp({ email, type: "email-verification" });
    if (error) {
      await reportUnexpected("resend_verification", error, isExpectedAuthError(error.code));
      return { error: messageForAuthError(error.code, locale) };
    }
    return { notice: AUTH_COPY[locale].verifyEmail.resent };
  },
);

/**
 * Starts a password reset. The next screen looks the same whether or not the email has an
 * account, so this form can't be used to find out who has signed up.
 */
export const requestPasswordResetAction = withErrorReporting(
  { operation: "auth.request_password_reset" },
  async (
  _previous: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> => {
  const locale = await getLocale();
  const values = { email: typed(formData, "email") };
  const parsed = parseEmailOnly(formData, locale);
  if (!parsed.ok) return { error: parsed.error, values };

  const { error } = await getAuth().emailOtp.sendVerificationOtp({
    email: parsed.input.email,
    type: "forget-password",
  });
  // An unknown address is not an error worth showing; a network failure or rate limit is.
  if (error && error.code !== "user_not_found") {
    await reportUnexpected("request_password_reset", error, isExpectedAuthError(error.code));
    return { error: messageForAuthError(error.code, locale), values };
  }

  await rememberPendingEmail("reset-password", parsed.input.email);
  redirect(RESET_PASSWORD_PATH);
  },
);

export const resetPasswordAction = withErrorReporting(
  { operation: "auth.reset_password" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const email = await readPendingEmail("reset-password");
    if (!email) redirect(FORGOT_PASSWORD_PATH);

    const parsed = parseResetPassword(formData, locale);
    if (!parsed.ok) return { error: parsed.error, values: {} };

    const { error } = await getAuth().emailOtp.resetPassword({ email, ...parsed.input });
    if (error) {
      await reportUnexpected("reset_password", error, isExpectedCodeError(error.code));
      return { error: messageForCodeError(error.code, locale), values: {} };
    }

    await forgetPendingEmail("reset-password");
    redirect(PASSWORD_CHANGED_PATH);
  },
);

export type SignOutState = { error: string } | null;

/** Leaves the session in place and reports it if Neon Auth couldn't end it, so nobody thinks they're signed out when they aren't. */
export const signOutAction = withErrorReporting(
  { operation: "auth.sign_out" },
  async (): Promise<SignOutState> => {
    const locale = await getLocale();
    const { error } = await getAuth().signOut();
    if (error) {
      await reportUnexpected("sign_out", error, false);
      return { error: AUTH_COPY[locale].errors.signOutFailed };
    }
    redirect("/");
  },
);
