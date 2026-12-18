import { eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { hostPayoutAccounts, payments, type HostPayoutAccountRow } from "@/lib/db/schema";
import type { Earnings } from "@/lib/payouts/rules";

/** Host payout accounts and earnings (issue #59). */

export async function findPayoutAccount(db: Database, userId: string): Promise<HostPayoutAccountRow | null> {
  if (!userId) throw new Error("findPayoutAccount needs the host's id");
  const [row] = await db.select().from(hostPayoutAccounts).where(eq(hostPayoutAccounts.userId, userId));
  return row ?? null;
}

/** Saves the host's payout account, replacing any earlier one. */
export async function savePayoutAccount(
  db: Database,
  values: Omit<HostPayoutAccountRow, "createdAt" | "updatedAt"> & { now: Date },
): Promise<void> {
  const { now, ...account } = values;
  await db
    .insert(hostPayoutAccounts)
    .values({ ...account, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: hostPayoutAccounts.userId, set: { ...account, updatedAt: now } });
}

/** What the event's payments earned its host (lib/payouts/rules.ts, Earnings). */
export async function eventEarnings(db: Database, eventId: string): Promise<Earnings> {
  const [row] = await db
    .select({
      paidSantim: sql<number>`coalesce(sum(${payments.amountSantim}) filter (where ${payments.status} = 'paid'), 0)::int`,
      feeSantim: sql<number>`coalesce(sum(${payments.medaFeeSantim}) filter (where ${payments.status} = 'paid'), 0)::int`,
      owedByMedaSantim: sql<number>`coalesce(sum(${payments.amountSantim} - ${payments.medaFeeSantim}) filter (where ${payments.status} = 'paid' and ${payments.payoutSubaccountId} is null), 0)::int`,
      refundsSantim: sql<number>`coalesce(sum(${payments.amountSantim}) filter (where ${payments.status} in ('refund_due', 'refund_pending', 'refunded')), 0)::int`,
    })
    .from(payments)
    .where(eq(payments.eventId, eventId));
  const paidSantim = Number(row?.paidSantim ?? 0);
  const feeSantim = Number(row?.feeSantim ?? 0);
  return {
    paidSantim,
    feeSantim,
    hostSantim: paidSantim - feeSantim,
    owedByMedaSantim: Number(row?.owedByMedaSantim ?? 0),
    refundsSantim: Number(row?.refundsSantim ?? 0),
  };
}
