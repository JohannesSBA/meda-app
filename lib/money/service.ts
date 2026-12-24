import "server-only";
import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { addMoneyEntry, bookingIncomeSantim, listMoneyEntries, removeMoneyEntry } from "@/lib/money/queries";
import { moneyTotals, monthPeriod } from "@/lib/money/rules";

/** A partner's month: every expense and other income, and the totals with what guests paid. For its owner only. */
export const loadMoneyMonth = withErrorReporting(
  (details: { organizationId: string; month: string }) => ({ operation: "money.month", details }),
  async ({ organizationId, month }: { organizationId: string; month: string }) => {
    const request = { organizationId, period: monthPeriod(month) };
    const [entries, bookingsSantim] = await Promise.all([listMoneyEntries(getDb(), request), bookingIncomeSantim(getDb(), request)]);
    return { entries, totals: moneyTotals(bookingsSantim, entries) };
  },
);

type AddRequest = Parameters<typeof addMoneyEntry>[1];
type RemoveRequest = Parameters<typeof removeMoneyEntry>[1];

/** `ownerId` is the signed-in person; each change checks they own a partner. The note stays out of error reports. */
export const recordMoney = withErrorReporting(
  ({ ownerId, entry }: AddRequest) => ({ operation: "money.add", userId: ownerId, details: { kind: entry.kind, category: entry.category } }),
  (request: AddRequest) => addMoneyEntry(getDb(), request),
);

export const removeMoney = withErrorReporting(
  ({ ownerId, entryId }: RemoveRequest) => ({ operation: "money.remove", userId: ownerId, details: { entryId } }),
  (request: RemoveRequest) => removeMoneyEntry(getDb(), request),
);
