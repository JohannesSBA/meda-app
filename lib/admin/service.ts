import "server-only";
import { headers } from "next/headers";
import { isAdminAccount } from "@/lib/admin/access";
import { cancelEventAsAdmin, findAccount, listAdminActions, recordAdminAction, removeBan, saveBan, searchAccounts, searchEventsForAdmin, type AdminAccount, type AdminEvent, type AdminLogEntry } from "@/lib/admin/queries";
import { confirmsName, decideAccountAction, parseAdminReason, type AccountActionRefusal } from "@/lib/admin/rules";
import { deleteAccountData } from "@/lib/account/queries";
import { reportRefundsOwed } from "@/lib/account/refunds";
import { getAuth } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { logger, withErrorReporting } from "@/lib/errors";
import { cancelAndTellGuests } from "@/lib/events/service";
import type { EditRefusal } from "@/lib/events/manage-rules";
import type { EmailFact } from "@/lib/email/layout";
import { notifyOwner } from "@/lib/notify-owner";
import { ADMIN_ROUTES } from "@/lib/routes";

/**
 * The admin page's actions (issue #80). Each one checks its own rules, writes Meda's
 * records and the audit log, and emails the owner. The
 * server actions in app/(app)/admin check that the caller is an admin before calling these.
 */

/** What the admin page shows for a search. An empty query shows no results, only the log. */
export type AdminOverview = { accounts: AdminAccount[]; events: AdminEvent[]; log: AdminLogEntry[] };

export const loadAdminOverview = withErrorReporting(
  ({ query }: { query: string }) => ({ operation: "admin.overview", details: { query } }),
  async ({ query }: { query: string }): Promise<AdminOverview> => {
    const db = getDb();
    const [accounts, events, log] = await Promise.all([searchAccounts(db, { query }), searchEventsForAdmin(db, { query }), listAdminActions(db)]);
    return { accounts, events, log };
  },
);

/** Tells the owner what an admin did, and why when they had to say. */
async function tellOwner(subject: string, text: string, facts: EmailFact[] = []): Promise<void> {
  await notifyOwner({ status: "info", subject, text, facts, action: { label: "Open the admin page", path: ADMIN_ROUTES.home } }, { logger });
}

export type AccountActionResult =
  | { ok: true }
  | { ok: false; reason: AccountActionRefusal | "no-account" | "reason" | "confirm" | "already-banned" | "not-banned" };

/** Bans the account: signs them out everywhere, refuses their sign-ins and hides their upcoming events. */
export const banAccount = withErrorReporting(
  ({ adminId, userId }: { adminId: string; userId: string; reason: unknown; now: Date }) => ({ operation: "admin.ban", userId: adminId, details: { target: userId } }),
  async ({ adminId, userId, reason: rawReason, now }: { adminId: string; userId: string; reason: unknown; now: Date }): Promise<AccountActionResult> => {
    const allowed = decideAccountAction({ adminId, targetId: userId, targetIsAdmin: await isAdminAccount(userId) });
    if (!allowed.ok) return allowed;
    const reason = parseAdminReason(rawReason);
    if (!reason) return { ok: false, reason: "reason" };
    const db = getDb();
    const account = await findAccount(db, userId);
    if (!account) return { ok: false, reason: "no-account" };
    if (account.ban) return { ok: false, reason: "already-banned" };

    const saved = await saveBan(db, { userId, label: account.name, reason, adminId, now });
    if (saved.ok) await tellOwner(`Admin banned ${account.name}`, `Admin ${adminId} banned ${account.name} (${userId}).`, [{ label: "Reason", value: reason }]);
    return saved;
  },
);

/** Lifts a ban: they can sign in again and their events show again. */
export const unbanAccount = withErrorReporting(
  ({ adminId, userId }: { adminId: string; userId: string; now: Date }) => ({ operation: "admin.unban", userId: adminId, details: { target: userId } }),
  async ({ adminId, userId, now }: { adminId: string; userId: string; now: Date }): Promise<AccountActionResult> => {
    const db = getDb();
    const account = await findAccount(db, userId);
    if (!account) return { ok: false, reason: "no-account" };
    if (!account.ban) return { ok: false, reason: "not-banned" };

    const removed = await removeBan(db, { userId, label: account.name, adminId, now });
    if (removed.ok) await tellOwner(`Admin unbanned ${account.name}`, `Admin ${adminId} lifted the ban on ${account.name} (${userId}).`);
    return removed;
  },
);

/**
 * Deletes the account, as if they deleted it themselves (Settings), and logs it: both or neither.
 */
export const deleteAccountAsAdmin = withErrorReporting(
  ({ adminId, userId }: { adminId: string; userId: string; confirm: unknown; reason: unknown; now: Date }) => ({ operation: "admin.delete_account", userId: adminId, details: { target: userId } }),
  async ({ adminId, userId, confirm, reason: rawReason, now }: { adminId: string; userId: string; confirm: unknown; reason: unknown; now: Date }): Promise<AccountActionResult> => {
    const allowed = decideAccountAction({ adminId, targetId: userId, targetIsAdmin: await isAdminAccount(userId) });
    if (!allowed.ok) return allowed;
    const reason = parseAdminReason(rawReason);
    if (!reason) return { ok: false, reason: "reason" };
    const db = getDb();
    const account = await findAccount(db, userId);
    if (!account) return { ok: false, reason: "no-account" };
    if (!confirmsName(confirm, account.name)) return { ok: false, reason: "confirm" };

    const { refundDue } = await db.transaction(async (tx) => {
      await recordAdminAction(tx, { adminId, action: "delete_account", targetKind: "account", targetId: userId, reason, now });
      return deleteAccountData(tx, { userId, now });
    });
    if (refundDue.length > 0) await reportRefundsOwed(userId, refundDue);
    await tellOwner("Admin deleted an account", `Admin ${adminId} deleted account ${userId}.`, [{ label: "Reason", value: reason }]);
    return { ok: true };
  },
);

export type EventActionResult = { ok: true; guests: number } | { ok: false; reason: EditRefusal | "not-host" | "no-event" | "reason" | "confirm" };

/**
 * Deletes the event (issue #80): like the host cancelling it, guests are notified and emailed and
 * paid bookings are owed a refund. The row stays, as a cancelled event, because payments point at it.
 */
export const deleteEventAsAdmin = withErrorReporting(
  ({ adminId, eventId }: { adminId: string; eventId: string; confirm: unknown; reason: unknown; now: Date }) => ({ operation: "admin.delete_event", userId: adminId, details: { eventId } }),
  async ({ adminId, eventId, confirm, reason: rawReason, now }: { adminId: string; eventId: string; confirm: unknown; reason: unknown; now: Date }): Promise<EventActionResult> => {
    const reason = parseAdminReason(rawReason);
    if (!reason) return { ok: false, reason: "reason" };
    const result = await cancelAndTellGuests({
      eventId,
      actorId: adminId,
      now,
      cancel: (db) => cancelEventAsAdmin(db, { eventId, adminId, reason, confirms: (title) => confirmsName(confirm, title), now }),
    });
    if (!result.ok) return { ok: false, reason: result.reason };
    await tellOwner(`Admin deleted the event ${result.title ?? eventId}`, `Admin ${adminId} deleted the event ${result.title ?? ""} (${eventId}).`, [
      { label: "Reason", value: reason },
      { label: "Guests told", value: String(result.cancelledGuestIds.length) },
    ]);
    return { ok: true, guests: result.cancelledGuestIds.length };
  },
);

export type ViewAsResult = { ok: true } | { ok: false; reason: AccountActionRefusal | "no-account" | "view-banned" };

/**
 * Starts viewing Meda as the person (issue #80, part 2), for support. Never another admin or
 * yourself. Logged and emailed to the owner at the start, so it is on record even if the admin
 * never stops it: it ends by itself after an hour.
 */
export const startViewingAs = withErrorReporting(
  ({ adminId, userId }: { adminId: string; userId: string; now: Date }) => ({ operation: "admin.impersonate_start", userId: adminId, details: { target: userId } }),
  async ({ adminId, userId, now }: { adminId: string; userId: string; now: Date }): Promise<ViewAsResult> => {
    const allowed = decideAccountAction({ adminId, targetId: userId, targetIsAdmin: await isAdminAccount(userId) });
    if (!allowed.ok) return allowed;
    const db = getDb();
    const account = await findAccount(db, userId);
    if (!account) return { ok: false, reason: "no-account" };
    // A banned account counts as signed out everywhere, so the admin would land signed out with no way back.
    if (account.ban) return { ok: false, reason: "view-banned" };

    await getAuth().api.startViewingAs({ body: { userId }, headers: await headers() });
    await recordAdminAction(db, { adminId, action: "impersonate_start", targetKind: "account", targetId: userId, targetLabel: account.name, now });
    await tellOwner(`Admin is viewing Meda as ${account.name}`, `Admin ${adminId} started viewing Meda as ${account.name} (${userId}).`);
    return { ok: true };
  },
);

/** Stops viewing as the person and logs it. `adminId` is the session's impersonatedBy. */
export const stopViewingAs = withErrorReporting(
  ({ adminId, userId }: { adminId: string; userId: string; label: string; now: Date }) => ({ operation: "admin.impersonate_stop", userId: adminId, details: { target: userId } }),
  async ({ adminId, userId, label, now }: { adminId: string; userId: string; label: string; now: Date }): Promise<void> => {
    await getAuth().api.stopViewingAs({ headers: await headers() });
    await recordAdminAction(getDb(), { adminId, action: "impersonate_stop", targetKind: "account", targetId: userId, targetLabel: label, now });
  },
);
