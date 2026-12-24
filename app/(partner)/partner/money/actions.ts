"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { blockedWhileViewingAs } from "@/lib/admin/viewing-as";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import { getLocale } from "@/lib/i18n/server";
import { refusedByLimit } from "@/lib/limits/service";
import { MONEY_COPY } from "@/lib/money-copy";
import { moneyValues, parseMoneyEntry, type MoneyErrors, type MoneyKind, type MoneyValues } from "@/lib/money/rules";
import { recordMoney, removeMoney } from "@/lib/money/service";
import { partnerMoneyPath } from "@/lib/routes";

/** What a refused form shows: what was typed stays. */
export type MoneyFormState = { error: string; errors: MoneyErrors; values: MoneyValues } | null;
export type RemoveMoneyState = { error: string } | null;

/** The signed-in person's id. Whether they own the partner is checked where the change is made. */
async function requireUserId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user) redirect(SIGN_IN_PATH);
  return user.id;
}

/** Writes down an expense or other income (MED-62), then opens its month. */
export const addMoneyAction = withErrorReporting(
  (...[kind]: [MoneyKind, MoneyFormState, FormData]) => ({ operation: "money.add_action", details: { kind } }),
  async (kind: MoneyKind, _previous: MoneyFormState, formData: FormData): Promise<MoneyFormState> => {
    const ownerId = await requireUserId();
    const values = moneyValues(formData);
    const refuse = (error: string, errors: MoneyErrors = {}) => ({ error, errors, values });
    const blocked = await blockedWhileViewingAs();
    if (blocked) return refuse(blocked);
    const copy = MONEY_COPY[await getLocale()];
    const now = new Date();
    const parsed = parseMoneyEntry(kind, values, now);
    if (!parsed.ok) return refuse(copy.errors.summary, parsed.errors);
    const limited = await refusedByLimit("recordMoney", { account: ownerId });
    if (limited) return refuse(limited);
    const result = await recordMoney({ ownerId, entry: parsed.entry, now });
    if (result.ok) redirect(partnerMoneyPath(parsed.entry.day.slice(0, 7)));
    return refuse(copy.errors[result.reason]);
  },
);

export const removeMoneyAction = withErrorReporting(
  (entryId: string) => ({ operation: "money.remove_action", details: { entryId } }),
  async (entryId: string): Promise<RemoveMoneyState> => {
    const ownerId = await requireUserId();
    const blocked = await blockedWhileViewingAs();
    if (blocked) return { error: blocked };
    const result = await removeMoney({ ownerId, entryId, now: new Date() });
    if (!result.ok) return { error: MONEY_COPY[await getLocale()].errors[result.reason] };
    refresh();
    return null;
  },
);
