import { and, eq, gt, inArray, isNull, ne, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { events, hostLimits, hostPayoutAccounts, hostPayouts, payments, userProfiles, users } from "@/lib/db/schema";
import { hostCaps, type HostCapPolicy, type SellingFacts } from "@/lib/hosts/selling";
import { HOST_TERMS_VERSION, hasAcceptedHostTerms } from "@/lib/hosts/terms";
import { BANK_CHANGE_HOLD_HOURS } from "@/lib/payouts/release";

/** Payout outcomes that count as a paid event that ran: the cap grows with each one (issue #83). */
const PAID_OUT = ["due", "sending", "paid"] as const;

/**
 * What decidePaidEvent needs about a host. Open events are their paid events that aren't cancelled
 * and have no payout decision yet (#82), and either haven't ended or still have money Meda holds,
 * other than `exceptEventId` (the one being edited).
 */
export async function loadSellingFacts(
  db: Database,
  { hostId, exceptEventId, policy, now }: { hostId: string; exceptEventId?: string; policy: HostCapPolicy; now: Date },
): Promise<SellingFacts> {
  const [profile] = await db
    .select({ name: users.name, hostTermsVersion: userProfiles.hostTermsVersion })
    .from(users)
    .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
    .where(eq(users.id, hostId));
  const [account] = await db
    .select({ accountName: hostPayoutAccounts.accountName, splitApprovedAt: hostPayoutAccounts.splitApprovedAt })
    .from(hostPayoutAccounts)
    .where(eq(hostPayoutAccounts.userId, hostId));
  const [limits] = await db.select({ capsLiftedAt: hostLimits.capsLiftedAt }).from(hostLimits).where(eq(hostLimits.userId, hostId));
  const [record] = await db
    .select({ paidOut: sql<number>`count(*)::int` })
    .from(hostPayouts)
    .where(and(eq(hostPayouts.hostId, hostId), inArray(hostPayouts.status, [...PAID_OUT])));
  const [open] = await db
    .select({
      spots: sql<number>`coalesce(sum(${events.capacity}), 0)::bigint`,
      sales: sql<number>`coalesce(sum(${events.capacity}::bigint * ${events.priceSantim}), 0)::bigint`,
    })
    .from(events)
    .leftJoin(hostPayouts, eq(hostPayouts.eventId, events.id))
    .where(
      and(
        eq(events.organizerId, hostId),
        gt(events.priceSantim, 0),
        eq(events.payment, "online"),
        isNull(events.cancelledAt),
        isNull(hostPayouts.id),
        // An event that is over counts only while Meda still holds money for it: one that sold
        // nothing never gets a payout row, and must not use up the cap for good.
        sql`(${events.startsAt} + make_interval(mins => ${events.durationMinutes}) > ${now} or exists (select 1 from ${payments} p where p.event_id = ${events.id} and p.status = 'paid' and p.payout_subaccount_id is null))`,
        exceptEventId ? ne(events.id, exceptEventId) : undefined,
      ),
    );
  const uncapped = Boolean(account?.splitApprovedAt) || Boolean(limits?.capsLiftedAt);
  return {
    hostName: profile?.name ?? null,
    acceptedHostTerms: hasAcceptedHostTerms(profile?.hostTermsVersion),
    payoutAccountName: account?.accountName ?? null,
    caps: hostCaps({ paidOutEvents: Number(record?.paidOut ?? 0), uncapped, policy }),
    openSpots: Number(open?.spots ?? 0),
    openSalesSantim: Number(open?.sales ?? 0),
  };
}

/** Lifts (`lifted` true) or restores the new-host cap. Returns whether anything changed. */
export async function setHostCapsLifted(db: Database, { hostId, adminId, lifted, now }: { hostId: string; adminId: string; lifted: boolean; now: Date }): Promise<boolean> {
  if (!lifted) {
    const rows = await db
      .update(hostLimits)
      .set({ capsLiftedAt: null, capsLiftedBy: null, updatedAt: now })
      .where(and(eq(hostLimits.userId, hostId), sql`${hostLimits.capsLiftedAt} is not null`))
      .returning({ userId: hostLimits.userId });
    return rows.length > 0;
  }
  const values = { capsLiftedAt: now, capsLiftedBy: adminId, updatedAt: now };
  const rows = await db
    .insert(hostLimits)
    .values({ userId: hostId, ...values })
    .onConflictDoUpdate({ target: hostLimits.userId, set: values, setWhere: isNull(hostLimits.capsLiftedAt) })
    .returning({ userId: hostLimits.userId });
  return rows.length > 0;
}

/**
 * Approves (or revokes) split payouts for the host's payout account. Approval names the account the
 * admin looked at (`subaccountId`): if the host has since replaced it, nothing is approved. Nor is
 * an account that replaced another in the last BANK_CHANGE_HOLD_HOURS (MED-45).
 * False when they have none or nothing changed.
 */
export async function setSplitApproved(
  db: Database,
  { hostId, adminId, approved, subaccountId, now }: { hostId: string; adminId: string; approved: boolean; subaccountId?: string | null; now: Date },
): Promise<boolean> {
  if (approved && !subaccountId) return false;
  const rows = await db
    .update(hostPayoutAccounts)
    .set({ splitApprovedAt: approved ? now : null, splitApprovedBy: approved ? adminId : null, updatedAt: now })
    .where(
      and(
        eq(hostPayoutAccounts.userId, hostId),
        approved ? and(
              isNull(hostPayoutAccounts.splitApprovedAt),
              eq(hostPayoutAccounts.chapaSubaccountId, subaccountId as string),
              sql`(${hostPayoutAccounts.replacedAt} is null or ${hostPayoutAccounts.replacedAt} + make_interval(hours => ${BANK_CHANGE_HOLD_HOURS}) <= ${now})`,
            ) : sql`${hostPayoutAccounts.splitApprovedAt} is not null`,
      ),
    )
    .returning({ userId: hostPayoutAccounts.userId });
  return rows.length > 0;
}

/**
 * Records that the host accepted the current host terms (issue #87). Returns false when they had
 * already accepted this version, so the first acceptance date is kept.
 */
export async function acceptHostTerms(db: Database, { userId, now }: { userId: string; now: Date }): Promise<boolean> {
  const accepted = { hostTermsVersion: HOST_TERMS_VERSION, hostTermsAcceptedAt: now };
  const rows = await db
    .insert(userProfiles)
    .values({ userId, ...accepted })
    .onConflictDoUpdate({
      target: userProfiles.userId,
      set: accepted,
      setWhere: sql`${userProfiles.hostTermsVersion} is distinct from ${HOST_TERMS_VERSION}`,
    })
    .returning({ userId: userProfiles.userId });
  return rows.length > 0;
}

/** When the host accepted the current host terms, or null when they haven't. */
export async function hostTermsAcceptedAt(db: Database, userId: string): Promise<Date | null> {
  const [row] = await db
    .select({ version: userProfiles.hostTermsVersion, acceptedAt: userProfiles.hostTermsAcceptedAt })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId));
  return row && hasAcceptedHostTerms(row.version) ? row.acceptedAt : null;
}
