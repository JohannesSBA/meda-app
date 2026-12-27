"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import type { AuthCall } from "@/lib/auth/call";
import { tellAboutAccountChange } from "@/lib/auth/change-emails";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isExpectedAuthError, messageForAuthError, parseCode } from "@/lib/auth/forms";
import { confirmSecondStep, loadSecondStep, renewBackupCodes, startSecondStep, turnOffSecondStep, type NewSecondStep } from "@/lib/auth/second-step";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/auth/session";
import { reportError, withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";

async function requireUser(): Promise<SessionUser> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

/** Words for a refused step; failures the person didn't cause are reported. */
async function explain(refusal: Extract<AuthCall, { ok: false }>, operation: string, userId: string): Promise<string> {
  if (!isExpectedAuthError(refusal)) {
    const { code, status } = refusal;
    await reportError(new Error(`Better Auth ${operation} failed: ${code ?? "no code"}`), { operation: `auth.${operation}`, userId, details: { code, status } });
  }
  return messageForAuthError(refusal, await getLocale());
}

const passwordIn = (formData: FormData) => {
  const password = formData.get("password");
  return typeof password === "string" ? password : "";
};

export type StartState = { started: NewSecondStep } | { error: string; field?: string } | null;

/** Step one: the password, answered with the secret for the person's app and their backup codes. */
export const startSecondStepAction = withErrorReporting(
  { operation: "auth.start_second_step" },
  async (_previous: StartState, formData: FormData): Promise<StartState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    const { isOn, use } = await loadSecondStep(user.id);
    if (isOn) return { error: SECOND_STEP_COPY[locale].setUp.already };
    if (use === "not-offered") return { error: SECOND_STEP_COPY[locale].setUp.notOffered };
    const password = passwordIn(formData);
    if (!password) return { error: AUTH_COPY[locale].errors.passwordRequired, field: "password" };
    const started = await startSecondStep(user, password);
    return started.ok ? { started: started.data } : { error: await explain(started, "start_second_step", user.id) };
  },
);

export type ConfirmState = { confirmed: true } | { error: string; field?: string } | null;

/** Step two: a code from the app proves it works, and turns the second step on. */
export const confirmSecondStepAction = withErrorReporting(
  { operation: "auth.confirm_second_step" },
  async (_previous: ConfirmState, formData: FormData): Promise<ConfirmState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    if ((await loadSecondStep(user.id)).isOn) return { error: SECOND_STEP_COPY[locale].setUp.already };
    const parsed = parseCode(formData, locale);
    if (!parsed.ok) return { error: AUTH_COPY[locale].errors.secondStepWrong, field: "code" };
    const confirmed = await confirmSecondStep(user, parsed.input.otp);
    if (!confirmed.ok) return { error: await explain(confirmed, "confirm_second_step", user.id) };
    await tellAboutAccountChange(user, "second-step-on");
    return { confirmed: true };
  },
);

export type NewCodesState = { backupCodes: string[] } | { error: string; field?: string } | null;

export const renewBackupCodesAction = withErrorReporting(
  { operation: "auth.renew_backup_codes" },
  async (_previous: NewCodesState, formData: FormData): Promise<NewCodesState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const password = passwordIn(formData);
    if (!password) return { error: AUTH_COPY[await getLocale()].errors.passwordRequired, field: "password" };
    const renewed = await renewBackupCodes(user, password);
    return renewed.ok ? { backupCodes: renewed.data } : { error: await explain(renewed, "renew_backup_codes", user.id) };
  },
);

export type TurnOffState = { off: true } | { error: string; field?: string } | null;

/** Turns the second step off. Never for an admin, who can't work without it. */
export const turnOffSecondStepAction = withErrorReporting(
  { operation: "auth.turn_off_second_step" },
  async (_previous: TurnOffState, formData: FormData): Promise<TurnOffState> => {
    const user = await requireUser();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    if ((await loadSecondStep(user.id)).use === "required") return { error: SECOND_STEP_COPY[locale].setUp.adminKeeps };
    const password = passwordIn(formData);
    if (!password) return { error: AUTH_COPY[locale].errors.passwordRequired, field: "password" };
    const turnedOff = await turnOffSecondStep(user, password);
    if (!turnedOff.ok) return { error: await explain(turnedOff, "turn_off_second_step", user.id) };
    await tellAboutAccountChange(user, "second-step-off");
    refresh();
    return { off: true };
  },
);
