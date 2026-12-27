import { and, asc, desc, eq, or, sql, type SQL } from "drizzle-orm";
import { hostBannedSql } from "@/lib/admin/ban-sql";
import type { AdminAction, AdminTarget } from "@/lib/admin/rules";
import type { Database } from "@/lib/db/client";
import { accountBans, adminActions, events, hostLimits, hostPayoutAccounts, sessions, users, type AdminActionRow } from "@/lib/db/schema";
import { cancelLockedEvent, type CancelEventResult } from "@/lib/events/manage";
import { bankHoldUntil } from "@/lib/payouts/release";
import { isUuid } from "@/lib/uuid";

/**
 * Data access for the admin page (issue #80): finding accounts and events, bans, and the audit
 * log. Every function trusts its caller to have checked the admin (lib/admin/access.ts isAdmin).
 */

/** How many accounts or events one admin search shows; the admin narrows the search for more. */
export const ADMIN_SEARCH_LIMIT = 20;
/** How many recent admin actions the admin page lists. */
export const ADMIN_LOG_LIMIT = 30;

/** Writes one audit log entry. Call inside the same transaction as the change it records. */
export async function recordAdminAction(
  db: Database,
  entry: { adminId: string; action: AdminAction; targetKind: AdminTarget; targetId: string; targetLabel?: string | null; reason?: string | null; now: Date },
): Promise<void> {
  if (!entry.adminId) throw new Error("recordAdminAction needs the admin's id");
  await db.insert(adminActions).values({
    adminId: entry.adminId,
    action: entry.action,
    targetKind: entry.targetKind,
    targetId: entry.targetId,
    targetLabel: entry.targetLabel ?? null,
    reason: entry.reason ?? null,
    createdAt: entry.now,
  });
}

/** A logged admin action, with the admin's name when Meda knows it. */
export type AdminLogEntry = AdminActionRow & { adminName: string | null };

/** The most recent admin actions, newest first. */
export async function listAdminActions(db: Database, { limit = ADMIN_LOG_LIMIT }: { limit?: number } = {}): Promise<AdminLogEntry[]> {
  return db
    .select({
      id: adminActions.id,
      adminId: adminActions.adminId,
      action: adminActions.action,
      targetKind: adminActions.targetKind,
      targetId: adminActions.targetId,
      targetLabel: adminActions.targetLabel,
      reason: adminActions.reason,
      createdAt: adminActions.createdAt,
      adminName: users.name,
    })
    .from(adminActions)
    .leftJoin(users, eq(users.id, adminActions.adminId))
    .orderBy(desc(adminActions.createdAt), desc(adminActions.id))
    .limit(limit);
}

/** An account as the admin page lists it. */
export type AdminAccount = {
  userId: string;
  name: string;
  email: string;
  isAdmin: boolean;
  ban: { reason: string; bannedAt: Date; bannedBy: string } | null;
  /** Their payout account and selling limits (issue #83). */
  payoutAccount: { accountName: string; bankName: string; subaccountId: string; splitApproved: boolean; holdUntil: Date | null } | null;
  capsLifted: boolean;
};

/** True when `query` is in `column`, ignoring case. strpos, so `%` and `_` are plain characters. */
function contains(column: unknown, query: string) {
  return sql`strpos(lower(${column}), lower(${query})) > 0`;
}

async function accountRows(db: Database, where: SQL | undefined, limit: number): Promise<AdminAccount[]> {
  const rows = await db
    .select({
      userId: users.id,
      name: users.name,
      email: users.email,
      isAdmin: sql<boolean>`${users.role} = 'admin'`,
      banReason: accountBans.reason,
      bannedAt: accountBans.bannedAt,
      bannedBy: accountBans.bannedBy,
      accountName: hostPayoutAccounts.accountName,
      bankName: hostPayoutAccounts.bankName,
      subaccountId: hostPayoutAccounts.chapaSubaccountId,
      splitApprovedAt: hostPayoutAccounts.splitApprovedAt,
      replacedAt: hostPayoutAccounts.replacedAt,
      capsLiftedAt: hostLimits.capsLiftedAt,
    })
    .from(users)
    .leftJoin(accountBans, eq(accountBans.userId, users.id))
    .leftJoin(hostPayoutAccounts, eq(hostPayoutAccounts.userId, users.id))
    .leftJoin(hostLimits, eq(hostLimits.userId, users.id))
    .where(where)
    .orderBy(sql`${accountBans.userId} is null`, asc(sql`lower(${users.name})`), asc(users.id))
    .limit(limit);
  return rows.map(({ banReason, bannedAt, bannedBy, accountName, bankName, subaccountId, splitApprovedAt, replacedAt, capsLiftedAt, ...account }) => ({
    ...account,
    ban: banReason !== null && bannedAt !== null && bannedBy !== null ? { reason: banReason, bannedAt, bannedBy } : null,
    payoutAccount: accountName !== null && bankName !== null && subaccountId !== null ? { accountName, bankName, subaccountId, splitApproved: splitApprovedAt !== null, holdUntil: bankHoldUntil(replacedAt) } : null,
    capsLifted: capsLiftedAt !== null,
  }));
}

/** Accounts whose name or email contains `query`, or whose id is `query`; banned first, then by name. */
export async function searchAccounts(db: Database, { query, limit = ADMIN_SEARCH_LIMIT }: { query: string; limit?: number }): Promise<AdminAccount[]> {
  const term = query.trim();
  if (!term) return [];
  return accountRows(db, or(contains(users.name, term), contains(users.email, term), eq(users.id, term)), limit);
}

/** The account with this id, or null when Meda doesn't know it. */
export async function findAccount(db: Database, userId: string): Promise<AdminAccount | null> {
  if (!userId) return null;
  const [row] = await accountRows(db, eq(users.id, userId), 1);
  return row ?? null;
}

/** An event as the admin page lists it. */
export type AdminEvent = {
  id: string;
  title: string;
  startsAt: Date;
  cancelledAt: Date | null;
  hostId: string | null;
  hostName: string | null;
  hostBanned: boolean;
};

/** Events whose title contains `query`, or whose id is `query`; ones not yet cancelled first, then soonest. */
export async function searchEventsForAdmin(db: Database, { query, limit = ADMIN_SEARCH_LIMIT }: { query: string; limit?: number }): Promise<AdminEvent[]> {
  const term = query.trim();
  if (!term) return [];
  return db
    .select({
      id: events.id,
      title: events.title,
      startsAt: events.startsAt,
      cancelledAt: events.cancelledAt,
      hostId: events.organizerId,
      hostName: users.name,
      hostBanned: hostBannedSql(),
    })
    .from(events)
    .leftJoin(users, eq(users.id, events.organizerId))
    .where(isUuid(term) ? or(eq(events.id, term), contains(events.title, term)) : contains(events.title, term))
    .orderBy(sql`${events.cancelledAt} is not null`, asc(events.startsAt), asc(events.id))
    .limit(limit);
}

export type BanResult = { ok: true } | { ok: false; reason: "already-banned" | "not-banned" };

/** Records the ban, which stops new sign-ins, ends the person's sessions and logs it, in one transaction. */
export async function saveBan(
  db: Database,
  { userId, label, reason, adminId, now }: { userId: string; label: string | null; reason: string; adminId: string; now: Date },
): Promise<BanResult> {
  return db.transaction(async (tx) => {
    const inserted = await tx
      .insert(accountBans)
      .values({ userId, reason, bannedBy: adminId, bannedAt: now })
      .onConflictDoNothing()
      .returning({ userId: accountBans.userId });
    if (inserted.length === 0) return { ok: false, reason: "already-banned" };
    await tx.delete(sessions).where(eq(sessions.userId, userId));
    await recordAdminAction(tx, { adminId, action: "ban", targetKind: "account", targetId: userId, targetLabel: label, reason, now });
    return { ok: true };
  });
}

/** Lifts the ban and logs it, in one transaction. */
export async function removeBan(
  db: Database,
  { userId, label, adminId, now }: { userId: string; label: string | null; adminId: string; now: Date },
): Promise<BanResult> {
  return db.transaction(async (tx) => {
    const removed = await tx.delete(accountBans).where(eq(accountBans.userId, userId)).returning({ userId: accountBans.userId });
    if (removed.length === 0) return { ok: false, reason: "not-banned" };
    await recordAdminAction(tx, { adminId, action: "unban", targetKind: "account", targetId: userId, targetLabel: label, now });
    return { ok: true };
  });
}

/** Whether Meda has a ban on record for this person. */
export async function isBanned(db: Database, userId: string): Promise<boolean> {
  const [row] = await db.select({ userId: accountBans.userId }).from(accountBans).where(eq(accountBans.userId, userId));
  return Boolean(row);
}

/** Log entries that name a deleted account lose the name (the id stays, for the record). */
export async function forgetAccountInLog(db: Database, userId: string): Promise<void> {
  await db
    .update(adminActions)
    .set({ targetLabel: null })
    .where(and(eq(adminActions.targetKind, "account"), eq(adminActions.targetId, userId)));
}


export type AdminCancelResult = CancelEventResult | { ok: false; reason: "no-event" | "confirm" };

/**
 * An admin deletes the event (issue #80). It works like the host cancelling it, so guests are
 * told and paid bookings are owed a refund; the row stays because payments point at it.
 * `confirms` checks the title the admin typed against the event's title read under the row lock.
 * The log entry is written in the same transaction.
 */
export async function cancelEventAsAdmin(
  db: Database,
  { eventId, adminId, reason, confirms, now }: { eventId: string; adminId: string; reason: string; confirms: (title: string) => boolean; now: Date },
): Promise<AdminCancelResult & { title?: string }> {
  if (!isUuid(eventId)) return { ok: false, reason: "no-event" };
  return db.transaction(async (tx) => {
    const [current] = await tx.select().from(events).where(eq(events.id, eventId)).for("update");
    if (!current) return { ok: false, reason: "no-event" };
    if (!confirms(current.title)) return { ok: false, reason: "confirm" };
    const result = await cancelLockedEvent(tx, current, now);
    if (!result.ok) return result;
    await recordAdminAction(tx, { adminId, action: "delete_event", targetKind: "event", targetId: eventId, targetLabel: current.title, reason, now });
    return { ...result, title: current.title };
  });
}

/** Authoritative, uncached authorization: an admin who turned the second step on (MED-44); unknown people and absent ids never grant access. */
export async function hasAdminAccess(db: Database, userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const [person] = await db.select({ role: users.role, secondStep: users.twoFactorEnabled }).from(users).where(eq(users.id, userId));
  return person?.role === "admin" && person.secondStep;
}

/** Whether this is an admin's account, ready to use its rights or not: for protecting it, never for allowing something. */
export async function hasAdminRole(db: Database, userId: string): Promise<boolean> {
  const [person] = await db.select({ role: users.role }).from(users).where(eq(users.id, userId));
  return person?.role === "admin";
}

/** Whether anyone is an admin yet: false only on a new database. */
export async function hasAnyAdmin(db: Database): Promise<boolean> {
  const [admin] = await db.select({ id: users.id }).from(users).where(eq(users.role, "admin")).limit(1);
  return admin !== undefined;
}
