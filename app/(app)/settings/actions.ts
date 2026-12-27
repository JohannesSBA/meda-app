"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAccountData } from "@/lib/account/queries";
import { reportRefundsOwed } from "@/lib/account/refunds";
import { AUTH_COPY } from "@/lib/auth/copy";
import { changeAccountPassword, confirmPassword, renameAccount, signOut } from "@/lib/auth/account-settings";
import { tellAboutAccountChange } from "@/lib/auth/change-emails";
import type { AuthCall } from "@/lib/auth/call";
import { isExpectedAuthError, messageForAuthError, parseChangePassword, parseDeleteAccount, parseName } from "@/lib/auth/forms";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInSession, getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/auth/session";
import { tooManyTriesMessage } from "@/lib/limits/answer";
import { BANK_CHANGE_HOLD_HOURS } from "@/lib/payouts/release";
import type { PayoutAccountField } from "@/lib/payouts/rules";
import { addPayoutAccount } from "@/lib/payouts/service";
import { acceptHostTerms } from "@/lib/hosts/service";
import { getDb } from "@/lib/db/client";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { endDevices } from "@/lib/devices/service";
import { reportError, withErrorReporting } from "@/lib/errors";
import { rememberBrowser } from "@/lib/auth/known-browser";
import { findPasswordOwner, passwordProblem } from "@/lib/auth/password-rules";
import { may } from "@/lib/organizations/rules";
import { loadMembership } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { getLocale } from "@/lib/i18n/server";

/** What a settings form shows after a submit. `values` keeps what was typed (never passwords). */
/** `field` names the input an error is about: it shows beside that field, not in a toast. */
export type SettingsFormState = { notice: string } | { error: string; field?: string; values?: { name?: string } } | null;

async function requireUser(): Promise<SessionUser> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user;
}

/** Words for a refused change; failures the person didn't cause are reported. */
async function explainFailure(refusal: Extract<AuthCall, { ok: false }>, operation: string, userId: string): Promise<string> {
  if (!isExpectedAuthError(refusal)) {
    const { code, status } = refusal;
    await reportError(new Error(`Better Auth ${operation} failed: ${code ?? "no code"}`), { operation: `settings.${operation}`, userId, details: { code, status } });
  }
  return messageForAuthError(refusal, await getLocale());
}

function typed(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export const updateNameAction = withErrorReporting(
  { operation: "settings.update_name" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const user = await requireUser();
    const locale = await getLocale();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked, values: { name: typed(formData, "name") } };
    const parsed = parseName(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field, values: { name: typed(formData, "name") } };

    const change = await renameAccount(parsed.input.name);
    if (!change.ok) {
      return { error: await explainFailure(change, "update_name", user.id), values: { name: parsed.input.name } };
    }
    refresh();
    return { notice: SETTINGS_COPY[locale].name.saved };
  },
);

export const changePasswordAction = withErrorReporting(
  { operation: "settings.change_password" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const user = await requireUser();
    const locale = await getLocale();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const parsed = parseChangePassword(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field };

    const owner = await findPasswordOwner(user.email);
    const problem = owner && passwordProblem(parsed.input.newPassword, owner, locale);
    if (problem) return { error: problem, field: "newPassword" };

    const change = await changeAccountPassword(user, parsed.input);
    if (!change.ok) return { error: await explainFailure(change, "change_password", user.id) };
    await rememberBrowser(user.email);
    await tellAboutAccountChange(user, "password");
    return { notice: SETTINGS_COPY[locale].password.saved };
  },
);

export const deleteAccountAction = withErrorReporting(
  { operation: "settings.delete_account" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const user = await requireUser();
    const locale = await getLocale();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const parsed = parseDeleteAccount(formData, locale);
    if (!parsed.ok) return { error: parsed.error, field: parsed.field };

    const confirmed = await confirmPassword(user, parsed.input.password);
    if (!confirmed.ok) return { error: await explainFailure(confirmed, "delete_account", user.id) };

    let refundDue: string[];
    try {
      ({ refundDue } = await deleteAccountData(getDb(), { userId: user.id, now: new Date() }));
    } catch (error) {
      // All or nothing: the account and everything in it is still there.
      await reportError(error, { operation: "settings.delete_account", userId: user.id });
      return { error: SETTINGS_COPY[locale].delete.failed };
    }
    // Their upcoming paid bookings were cancelled (issue #88): refunds aren't automated, so tell the owner.
    if (refundDue.length > 0) await reportRefundsOwed(user.id, refundDue);
    await signOut();
    redirect("/");
  },
);

/** Signs the person out on the device whose id is in `device`, or without one on all but this one (MED-43). */
export const signOutDevicesAction = withErrorReporting(
  { operation: "settings.sign_out_devices" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const session = await getSignedInSession();
    if (!session) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const deviceId = typed(formData, "device") || undefined;
    await endDevices({ userId: session.user.id, currentId: session.id, deviceId });
    refresh();
    const copy = DEVICES_COPY[await getLocale()];
    return { notice: deviceId ? copy.signedOut : copy.othersSignedOut };
  },
);

/** What the bank account form shows after a submit. The form keeps what was typed; the account number is never sent back. */
export type PayoutFormState =
  | { notice: string }
  | { error: string; field?: string; fieldErrors?: Partial<Record<PayoutAccountField, string>> }
  | null;

/** Registers the host's bank account with Chapa for their share of paid events (issue #59), once they typed their password (MED-45). */
export const addPayoutAccountAction = withErrorReporting(
  { operation: "settings.add_payout_account" },
  async (_previous: PayoutFormState, formData: FormData): Promise<PayoutFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    // Only a partner's owner is paid (MED-18), so its staff have no payout account to set up.
    const membership = await loadMembership(user.id);
    if (membership && !may(membership, "manageVenue")) return { error: PARTNER_WORKSPACE_COPY[locale].team.errors["not-owner"] };
    const password = typed(formData, "password");
    if (!password) return { error: AUTH_COPY[locale].errors.passwordRequired, field: "password" };
    const confirmed = await confirmPassword(user, password);
    if (!confirmed.ok) return { error: await explainFailure(confirmed, "add_payout_account", user.id) };

    const copy = SETTINGS_COPY[locale].payouts;
    const raw = { bankCode: formData.get("bankCode"), accountName: formData.get("accountName"), accountNumber: formData.get("accountNumber") };
    const result = await addPayoutAccount({ host: { id: user.id, name: user.name }, raw, now: new Date() });
    if (result.ok) {
      await tellAboutAccountChange(user, result.replaced ? "bank-replaced" : "bank-added");
      refresh();
      return { notice: result.replaced ? copy.replaced(BANK_CHANGE_HOLD_HOURS) : copy.saved };
    }
    if (result.reason === "too-many-tries") return { error: tooManyTriesMessage(result.waitMinutes, locale) };
    if (result.reason === "invalid") {
      const fieldErrors = Object.fromEntries(result.fields.map((field) => [field, copy.errors[field]]));
      return { error: result.fields.map((field) => copy.errors[field]).join(" "), fieldErrors };
    }
    return { error: copy.errors[result.reason] };
  },
);

/** The host accepts Meda's current host terms before their first paid event (issue #87). */
export const acceptHostTermsAction = withErrorReporting(
  { operation: "settings.accept_host_terms" },
  async (): Promise<SettingsFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    // Agreeing to terms is the person's own act: an admin viewing as them can't do it.
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    await acceptHostTerms({ userId: user.id, now: new Date() });
    refresh();
    return { notice: SETTINGS_COPY[await getLocale()].hostTerms.accepted };
  },
);
