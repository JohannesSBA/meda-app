import "server-only";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { bookingIncomeSantim, insertMoneyEntry, listMoneyEntries, markMoneyEntryRemoved, ownsSpace } from "@/lib/money/queries";
import { moneyTotals, monthPeriod, type MoneyEntryInput } from "@/lib/money/rules";
import { lockWorkspace } from "@/lib/organizations/queries";

/** A partner's month: every expense and other income, and the totals with what guests paid. For its owner only. */
export const loadMoneyMonth = withErrorReporting(
  (details: { organizationId: string; month: string }) => ({ operation: "money.month", details }),
  async ({ organizationId, month }: { organizationId: string; month: string }) => {
    const request = { organizationId, period: monthPeriod(month) };
    const [entries, bookingsSantim] = await Promise.all([listMoneyEntries(getDb(), request), bookingIncomeSantim(getDb(), request)]);
    return { entries, totals: moneyTotals(bookingsSantim, entries) };
  },
);

type AddRequest = { ownerId: string; entry: MoneyEntryInput; now: Date };
type AddResult = { ok: true } | { ok: false; reason: "not-owner" | "no-space" };

/** `ownerId` is the signed-in person; each change checks they own a partner. The note stays out of error reports. */
export const recordMoney = withErrorReporting(
  ({ ownerId, entry }: AddRequest) => ({ operation: "money.add", userId: ownerId, details: { kind: entry.kind, category: entry.category } }),
  ({ ownerId, entry, now }: AddRequest): Promise<AddResult> =>
    getDb().transaction(async (tx) => {
      const workspace = await lockWorkspace(tx, ownerId);
      if (workspace?.role !== "owner") return { ok: false, reason: "not-owner" };
      const { organizationId } = workspace;
      if (entry.spaceId !== null && !(await ownsSpace(tx, { organizationId, spaceId: entry.spaceId }))) return { ok: false, reason: "no-space" };
      await insertMoneyEntry(tx, { organizationId, entry, recordedBy: ownerId, now });
      return { ok: true };
    }),
);

type RemoveRequest = { ownerId: string; entryId: string; now: Date };
type RemoveResult = { ok: true } | { ok: false; reason: "not-owner" | "already-removed" };

export const removeMoney = withErrorReporting(
  ({ ownerId, entryId }: RemoveRequest) => ({ operation: "money.remove", userId: ownerId, details: { entryId } }),
  ({ ownerId, entryId, now }: RemoveRequest): Promise<RemoveResult> =>
    getDb().transaction(async (tx) => {
      const workspace = await lockWorkspace(tx, ownerId);
      if (workspace?.role !== "owner") return { ok: false, reason: "not-owner" };
      const removed = await markMoneyEntryRemoved(tx, { organizationId: workspace.organizationId, entryId, removedBy: ownerId, now });
      return removed ? { ok: true } : { ok: false, reason: "already-removed" };
    }),
);
