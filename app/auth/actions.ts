"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { signOut } from "@/lib/auth/account-settings";
import { callAuth, type AuthCall } from "@/lib/auth/call";
import { tellAboutAccountChange } from "@/lib/auth/change-emails";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isExpectedAuthError, messageForAuthError, PASSWORD_MIN_LENGTH, parseCode, parseEmailOnly, parseResetPassword, parseSignIn, parseSignUp, type AuthFormState } from "@/lib/auth/forms";
import { countSignedOutTry, rememberBrowser } from "@/lib/auth/known-browser";
import { findPasswordOwner, passwordProblem } from "@/lib/auth/password-rules";
import { forgetPendingEmail, readPendingEmail, rememberPendingEmail } from "@/lib/auth/pending-email";
import { rememberReturnPath } from "@/lib/auth/return-cookie";
import { AFTER_SIGN_IN_PATH, FORGOT_PASSWORD_PATH, getAuth, getSignedInUser, PASSWORD_CHANGED_PATH, RESET_PASSWORD_PATH, SECOND_STEP_PATH, SIGN_UP_PATH, VERIFY_EMAIL_PATH } from "@/lib/auth/server";
import { passSecondStep } from "@/lib/auth/second-step";
import { readSecondStepCode } from "@/lib/auth/second-step-codes";
import { maySignUp } from "@/lib/auth/sign-up-access";
import type { CodePurpose } from "@/lib/auth/codes";
import { getDb } from "@/lib/db/client";
import { finishSignIn } from "@/lib/devices/service";
import { reportError, withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import type { Locale } from "@/lib/i18n/locales";
import { tooManyTriesMessage } from "@/lib/limits/answer";
import { checkLimit } from "@/lib/limits/service";
import { isPersonKnown } from "@/lib/people/queries";

type Refusal = Extract<AuthCall, { ok: false }>;

function typed(formData: FormData, key: string): string | undefined {
  const value = formData.get(key);
  return typeof value === "string" ? value : undefined;
}

/** Words for a refused call. One the person can't fix also goes to the error alerts, without emails or passwords. */
async function explain(operation: string, refusal: Refusal, locale: Locale): Promise<string> {
  if (!isExpectedAuthError(refusal)) {
    const { code, status } = refusal;
    await reportError(new Error(`Better Auth ${operation} failed: ${code ?? "no code"}`), { operation: `auth.${operation}`, details: { code, status } });
  }
  return messageForAuthError(refusal, locale);
}

/** Emails a new code, unless this address asked for too many. An address without an account gets none, and nobody is told. */
async function sendCode(email: string, type: CodePurpose): Promise<AuthCall> {
  const limit = await countSignedOutTry("sendCode", email);
  if (!limit.ok) return { ok: false, waitMinutes: limit.waitMinutes };
  return callAuth(getAuth().api.sendVerificationOTP({ body: { email, type } }));
}

export const signInAction = withErrorReporting(
  { operation: "auth.sign_in" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const values = { email: typed(formData, "email") };
    const parsed = parseSignIn(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field, values };
    const { email } = parsed.input;
    const limit = await countSignedOutTry("signIn", email);
    if (!limit.ok) return { error: tooManyTriesMessage(limit.waitMinutes, locale), values };
    await rememberReturnPath(formData);

    const signedIn = await callAuth(getAuth().api.signInEmail({ body: parsed.input, headers: await headers() }));
    if (signedIn.ok) {
      await limit.giveBack();
      // Not signed in yet: the code comes first, and the page to return to waits with it.
      if ("twoFactorRedirect" in signedIn.data) redirect(SECOND_STEP_PATH);
      await rememberBrowser(email);
      redirect(await finishSignIn(signedIn.data.token));
    }
    if (signedIn.code !== "EMAIL_NOT_VERIFIED") return { error: await explain("sign_in", signedIn, locale), values };

    // The password is right, but they never typed the sign-up code, which has expired by now.
    await limit.giveBack();
    const sent = await sendCode(email, "email-verification");
    if (!sent.ok) return { error: await explain("sign_in", sent, locale), values };
    await rememberPendingEmail("verify-email", email);
    redirect(VERIFY_EMAIL_PATH);
  },
);

/** The code after a right password, from the person's app or one of their backup codes (MED-44). */
export const secondStepAction = withErrorReporting(
  { operation: "auth.second_step" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    if (await getSignedInUser()) redirect(AFTER_SIGN_IN_PATH);
    const code = readSecondStepCode(formData.get("code"));
    if (!code) return { error: AUTH_COPY[locale].errors.secondStepInvalid, field: "code", values: {} };
    const passed = await passSecondStep(code);
    if (!passed.ok) return { error: await explain("second_step", passed, locale), values: {} };
    await rememberBrowser(passed.data.user.email);
    redirect(await finishSignIn(passed.data.token));
  },
);

export const signUpAction = withErrorReporting(
  { operation: "auth.sign_up" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const values = { name: typed(formData, "name"), email: typed(formData, "email") };
    const parsed = parseSignUp(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field, values };
    const { name, email, password } = parsed.input;
    const problem = passwordProblem(password, { name, email, minLength: PASSWORD_MIN_LENGTH }, locale);
    if (problem) return { error: problem, field: "password", values };
    const limit = await checkLimit("signUp", { email });
    if (!limit.ok) return { error: tooManyTriesMessage(limit.waitMinutes, locale), values };
    if (!(await maySignUp({ email, now: new Date() }))) return { error: AUTH_COPY[locale].errors.inviteOnly, values };
    await rememberReturnPath(formData);

    const created = await callAuth(getAuth().api.signUpEmail({ body: parsed.input }));
    if (!created.ok) return { error: await explain("sign_up", created, locale), values };
    // For an email that has an account, Better Auth answers with a made-up person. Meda says so instead,
    // because someone who forgot they had signed up would wait for a code that never comes.
    if (!(await isPersonKnown(getDb(), created.data.user.id))) return { error: AUTH_COPY[locale].errors.emailTaken, values };

    const sent = await sendCode(email, "email-verification");
    if (!sent.ok) return { error: await explain("sign_up", sent, locale), values };
    await rememberPendingEmail("verify-email", email);
    redirect(VERIFY_EMAIL_PATH);
  },
);

/** Checks the emailed code and, once it matches, signs the person in. */
export const verifyEmailAction = withErrorReporting(
  { operation: "auth.verify_email" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const email = await readPendingEmail("verify-email");
    if (!email) redirect(SIGN_UP_PATH);

    const parsed = parseCode(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field, values: {} };
    const limit = await countSignedOutTry("useCode", email);
    if (!limit.ok) return { error: tooManyTriesMessage(limit.waitMinutes, locale), values: {} };

    const verified = await callAuth(getAuth().api.verifyEmailOTP({ body: { email, otp: parsed.input.otp }, headers: await headers() }));
    if (!verified.ok) return { error: await explain("verify_email", verified, locale), values: {} };

    await rememberBrowser(email);
    await forgetPendingEmail("verify-email");
    redirect(await finishSignIn(verified.data.token));
  },
);

export type NoticeState = { notice: string } | { error: string } | null;

export const resendVerificationCodeAction = withErrorReporting(
  { operation: "auth.resend_verification" },
  async (): Promise<NoticeState> => {
    const locale = await getLocale();
    const email = await readPendingEmail("verify-email");
    if (!email) redirect(SIGN_UP_PATH);

    const sent = await sendCode(email, "email-verification");
    if (!sent.ok) return { error: await explain("resend_verification", sent, locale) };
    return { notice: AUTH_COPY[locale].verifyEmail.resent };
  },
);

/**
 * Starts a password reset. The next screen looks the same whether or not the email has an
 * account, so this form can't be used to find out who has signed up.
 */
export const requestPasswordResetAction = withErrorReporting(
  { operation: "auth.request_password_reset" },
  async (_previous: AuthFormState, formData: FormData): Promise<AuthFormState> => {
    const locale = await getLocale();
    const values = { email: typed(formData, "email") };
    const parsed = parseEmailOnly(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field, values };

    await rememberReturnPath(formData);
    const sent = await sendCode(parsed.input.email, "forget-password");
    if (!sent.ok) return { error: await explain("request_password_reset", sent, locale), values };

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
    if (!parsed.ok) return { error: parsed.error, field: parsed.field, values: {} };
    const limit = await countSignedOutTry("useCode", email);
    if (!limit.ok) return { error: tooManyTriesMessage(limit.waitMinutes, locale), values: {} };

    // The code is checked first: only its owner may learn whether the account needs a longer password.
    const checked = await callAuth(getAuth().api.checkVerificationOTP({ body: { email, otp: parsed.input.otp, type: "forget-password" } }));
    if (!checked.ok) return { error: await explain("reset_password", checked, locale), values: {} };
    const owner = await findPasswordOwner(email);
    const problem = owner && passwordProblem(parsed.input.password, owner, locale);
    if (problem) return { error: problem, field: "password", values: {} };

    const reset = await callAuth(getAuth().api.resetPasswordEmailOTP({ body: { email, ...parsed.input } }));
    if (!reset.ok) return { error: await explain("reset_password", reset, locale), values: {} };

    await tellAboutAccountChange({ email }, "password");
    await forgetPendingEmail("reset-password");
    redirect(PASSWORD_CHANGED_PATH);
  },
);

export type SignOutState = { error: string } | null;

/** Leaves the session in place and reports it if it couldn't be ended, so nobody thinks they're signed out when they aren't. */
export const signOutAction = withErrorReporting(
  { operation: "auth.sign_out" },
  async (): Promise<SignOutState> => {
    const locale = await getLocale();
    const ended = await signOut();
    if (!ended.ok) {
      await explain("sign_out", ended, locale);
      return { error: AUTH_COPY[locale].errors.signOutFailed };
    }
    redirect("/");
  },
);
