import "server-only";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { bookingIncomeSantim, insertMoneyEntry, listMoneyEntries, markMoneyEntryRemoved, ownsSpace } from "@/lib/money/queries";
import { moneyTotals, monthPeriod, type MoneyEntryInput } from "@/lib/money/rules";
import { lockWorkspace } from "@/lib/organizations/queries";
import { may } from "@/lib/organizations/rules";

/** A partner's month: every expense and other income, and the totals with what guests paid. Who may see the totals is up to the screen (`seeReports`). */
export const loadMoneyMonth = withErrorReporting(
  (details: { organizationId: string; month: string }) => ({ operation: "money.month", details }),
  async ({ organizationId, month }: { organizationId: string; month: string }) => {
    const request = { organizationId, period: monthPeriod(month) };
    const [entries, bookingsSantim] = await Promise.all([listMoneyEntries(getDb(), request), bookingIncomeSantim(getDb(), request)]);
    return { entries, totals: moneyTotals(bookingsSantim, entries) };
  },
);

type AddRequest = { actorId: string; entry: MoneyEntryInput; now: Date };
type AddResult = { ok: true } | { ok: false; reason: "not-allowed" | "no-space" };

/** `actorId` is the signed-in person; each change checks their role in the partner. The note stays out of error reports. */
export const recordMoney = withErrorReporting(
  ({ actorId, entry }: AddRequest) => ({ operation: "money.add", userId: actorId, details: { kind: entry.kind, category: entry.category } }),
  ({ actorId, entry, now }: AddRequest): Promise<AddResult> =>
    getDb().transaction(async (tx) => {
      const workspace = await lockWorkspace(tx, actorId);
      if (!workspace || !may(workspace, "recordMoney")) return { ok: false, reason: "not-allowed" };
      const { organizationId } = workspace;
      if (entry.spaceId !== null && !(await ownsSpace(tx, { organizationId, spaceId: entry.spaceId }))) return { ok: false, reason: "no-space" };
      await insertMoneyEntry(tx, { organizationId, entry, recordedBy: actorId, now });
      return { ok: true };
    }),
);

type RemoveRequest = { actorId: string; entryId: string; now: Date };
type RemoveResult = { ok: true } | { ok: false; reason: "not-allowed" | "already-removed" };

export const removeMoney = withErrorReporting(
  ({ actorId, entryId }: RemoveRequest) => ({ operation: "money.remove", userId: actorId, details: { entryId } }),
  ({ actorId, entryId, now }: RemoveRequest): Promise<RemoveResult> =>
    getDb().transaction(async (tx) => {
      const workspace = await lockWorkspace(tx, actorId);
      if (!workspace || !may(workspace, "recordMoney")) return { ok: false, reason: "not-allowed" };
      const removed = await markMoneyEntryRemoved(tx, { organizationId: workspace.organizationId, entryId, removedBy: actorId, now });
      return removed ? { ok: true } : { ok: false, reason: "already-removed" };
    }),
);
