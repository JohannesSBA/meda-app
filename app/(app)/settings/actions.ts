"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { deleteAccountData } from "@/lib/account/queries";
import { reportRefundsOwed } from "@/lib/account/refunds";
import { changeAccountPassword, deleteAccount, renameAccount, type AccountChange } from "@/lib/auth/account-settings";
import { AUTH_COPY } from "@/lib/auth/copy";
import { isExpectedAuthError, messageForAuthError, parseChangePassword, parseDeleteAccount, parseName } from "@/lib/auth/forms";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { addPayoutAccount } from "@/lib/payouts/service";
import { acceptHostTerms } from "@/lib/hosts/service";
import { getDb } from "@/lib/db/client";
import { reportError, withErrorReporting } from "@/lib/errors";
import { rememberPerson } from "@/lib/people/queries";
import { loadMembership } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { SETTINGS_COPY } from "@/lib/settings-copy";
import { getLocale } from "@/lib/i18n/server";

/** What a settings form shows after a submit. `values` keeps what was typed (never passwords). */
export type SettingsFormState = { notice: string } | { error: string; values?: { name?: string } } | null;

async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

/**
 * Better Auth answers a wrong current password with INVALID_PASSWORD, which Neon's normalizer
 * passes on as `invalid_credentials` or `invalid_password`.
 */
const WRONG_PASSWORD_CODES: ReadonlySet<string> = new Set(["invalid_credentials", "invalid_password"]);

/** Words for a failed change; failures the person didn't cause are reported. */
async function explainFailure(change: Extract<AccountChange, { ok: false }>, operation: string, userId: string): Promise<string> {
  const locale = await getLocale();
  if (change.code && WRONG_PASSWORD_CODES.has(change.code)) return AUTH_COPY[locale].errors.wrongCurrentPassword;
  if (!isExpectedAuthError(change.code)) {
    await reportError(new Error(`Neon Auth ${operation} failed: ${change.code ?? "no code"}`), {
      operation: `settings.${operation}`,
      userId,
      details: { code: change.code, status: change.status },
    });
  }
  return messageForAuthError(change.code, locale);
}

function typed(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export const updateNameAction = withErrorReporting(
  { operation: "settings.update_name" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const userId = await requireUserId();
    const locale = await getLocale();
    const parsed = parseName(formData, locale);
    if (!parsed.ok) return { error: parsed.error, values: { name: typed(formData, "name") } };

    const change = await renameAccount(parsed.input.name);
    if (!change.ok) {
      return { error: await explainFailure(change, "update_name", userId), values: { name: parsed.input.name } };
    }
    // Others see this name on events the person hosts and books (lib/people/queries.ts).
    await rememberPerson(getDb(), { userId, name: parsed.input.name, now: new Date() });
    refresh();
    return { notice: SETTINGS_COPY[locale].name.saved };
  },
);

export const changePasswordAction = withErrorReporting(
  { operation: "settings.change_password" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const userId = await requireUserId();
    const locale = await getLocale();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const parsed = parseChangePassword(formData, locale);
    if (!parsed.ok) return { error: parsed.error };

    const change = await changeAccountPassword(parsed.input.currentPassword, parsed.input.newPassword);
    if (!change.ok) return { error: await explainFailure(change, "change_password", userId) };
    return { notice: SETTINGS_COPY[locale].password.saved };
  },
);

export const deleteAccountAction = withErrorReporting(
  { operation: "settings.delete_account" },
  async (_previous: SettingsFormState, formData: FormData): Promise<SettingsFormState> => {
    const userId = await requireUserId();
    const locale = await getLocale();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const parsed = parseDeleteAccount(formData, locale);
    if (!parsed.ok) return { error: parsed.error };

    let change: AccountChange;
    try {
      change = await deleteAccount(userId, parsed.input.password);
    } catch (error) {
      // Missing Neon admin settings or a Neon API failure: the account is still there.
      await reportError(error, { operation: "settings.delete_account", userId });
      return { error: SETTINGS_COPY[locale].delete.failed };
    }
    if (!change.ok) return { error: await explainFailure(change, "delete_account", userId) };
    // Only once the account is gone (the password was right). The account can't come back, so a
    // failure here is reported for someone to clean up by hand, and the person still leaves.
    try {
      const { refundDue } = await deleteAccountData(getDb(), { userId, now: new Date() });
      // Their upcoming paid bookings were cancelled (issue #88): refunds aren't automated, so tell the owner.
      if (refundDue.length > 0) await reportRefundsOwed(userId, refundDue);
    } catch (error) {
      await reportError(error, { operation: "settings.delete_account_data", userId });
    }
    redirect("/");
  },
);

/** What the bank account form shows after a submit. The form keeps what was typed; the account number is never sent back. */
export type PayoutFormState = { notice: string } | { error: string } | null;

/** Registers the host's bank account with Chapa for their share of paid events (issue #59). */
export const addPayoutAccountAction = withErrorReporting(
  { operation: "settings.add_payout_account" },
  async (_previous: PayoutFormState, formData: FormData): Promise<PayoutFormState> => {
    const user = await getSignedInUser();
    if (!user) redirect(SIGN_IN_PATH);
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const locale = await getLocale();
    // Only a partner's owner is paid (MED-18), so its staff have no payout account to set up.
    if ((await loadMembership(user.id))?.role === "staff") return { error: PARTNER_WORKSPACE_COPY[locale].team.errors["not-owner"] };
    const copy = SETTINGS_COPY[locale].payouts;
    const raw = { bankCode: formData.get("bankCode"), accountName: formData.get("accountName"), accountNumber: formData.get("accountNumber") };
    const result = await addPayoutAccount({ host: { id: user.id, name: user.name }, raw, now: new Date() });
    if (result.ok) {
      refresh();
      return { notice: copy.saved };
    }
    const error = result.reason === "invalid" ? result.fields.map((field) => copy.errors[field]).join(" ") : copy.errors[result.reason];
    return { error };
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
    await acceptHostTerms({ userId: user.id, name: user.name, now: new Date() });
    refresh();
    return { notice: SETTINGS_COPY[await getLocale()].hostTerms.accepted };
  },
);
