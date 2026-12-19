import "server-only";
import { findAccount, recordAdminAction } from "@/lib/admin/queries";
import type { AdminAction } from "@/lib/admin/rules";
import { getDb } from "@/lib/db/client";
import { logger, withErrorReporting } from "@/lib/errors";
import { acceptHostTerms as recordHostTerms, hostTermsAcceptedAt, setHostCapsLifted, setSplitApproved } from "@/lib/hosts/queries";
import { rememberPerson } from "@/lib/people/queries";
import { notifyOwner } from "@/lib/notify-owner";

/** What an admin can change about a host's selling (issue #83). */
export const HOST_SELLING_CHANGES = ["lift-caps", "restore-caps", "approve-split", "revoke-split"] as const;
export type HostSellingChange = (typeof HOST_SELLING_CHANGES)[number];

export function parseHostSellingChange(value: unknown): HostSellingChange | null {
  return typeof value === "string" && (HOST_SELLING_CHANGES as readonly string[]).includes(value) ? (value as HostSellingChange) : null;
}

/** How the owner's email describes each change. */
const DONE: Record<HostSellingChange, string> = {
  "lift-caps": "lifted the new-host limit for",
  "restore-caps": "put the new-host limit back for",
  "approve-split": "approved paying at checkout for",
  "revoke-split": "stopped paying at checkout for",
};

const ACTIONS: Record<HostSellingChange, AdminAction> = {
  "lift-caps": "lift_host_caps",
  "restore-caps": "restore_host_caps",
  "approve-split": "approve_split_payouts",
  "revoke-split": "revoke_split_payouts",
};

export type HostSellingResult = { ok: true } | { ok: false; reason: "no-account" | "banned" | "unchanged" };

/**
 * Lifts or restores a host's new-host cap, or approves or revokes split payouts (the money goes to
 * the host at checkout instead of after the event, #82). A banned host can't be given either, and
 * every change is written to the admin log in the same transaction.
 */
export const changeHostSelling = withErrorReporting(
  ({ adminId, userId, change }: { adminId: string; userId: string; change: HostSellingChange; subaccountId?: string | null; now: Date }) => ({
    operation: "admin.host_selling",
    userId: adminId,
    details: { target: userId, change },
  }),
  async ({ adminId, userId, change, subaccountId, now }: { adminId: string; userId: string; change: HostSellingChange; subaccountId?: string | null; now: Date }): Promise<HostSellingResult> => {
    const db = getDb();
    const account = await findAccount(db, userId);
    if (!account) return { ok: false, reason: "no-account" };
    const giving = change === "lift-caps" || change === "approve-split";
    if (giving && account.ban) return { ok: false, reason: "banned" };
    const result = await db.transaction(async (tx): Promise<HostSellingResult> => {
      const changed =
        change === "lift-caps" || change === "restore-caps"
          ? await setHostCapsLifted(tx, { hostId: userId, adminId, lifted: change === "lift-caps", now })
          : await setSplitApproved(tx, { hostId: userId, adminId, approved: change === "approve-split", subaccountId, now });
      if (!changed) return { ok: false, reason: "unchanged" };
      await recordAdminAction(tx, { adminId, action: ACTIONS[change], targetKind: "account", targetId: userId, targetLabel: account.name, now });
      return { ok: true };
    });
    // Every admin action is emailed to the owner (AGENTS.md §17), after it is saved.
    if (result.ok) {
      await notifyOwner({ subject: `Admin ${DONE[change]} ${account.name}`, text: `Admin ${adminId} ${DONE[change]} ${account.name} (${userId}).` }, { logger });
    }
    return result;
  },
);

/** When the host accepted the current host terms (issue #87), for Settings; null when they haven't. */
export const loadHostTermsAcceptedAt = withErrorReporting(
  (userId: string) => ({ operation: "hosts.terms_accepted_at", userId }),
  async (userId: string): Promise<Date | null> => hostTermsAcceptedAt(getDb(), userId),
);

/**
 * The host accepts the current host terms (issue #87). Remembers their name first, so a host whose
 * first action on Meda is this still has a profile to record it on. Accepting again keeps the date.
 */
export const acceptHostTerms = withErrorReporting(
  ({ userId }: { userId: string; name: string; now: Date }) => ({ operation: "hosts.accept_terms", userId }),
  async ({ userId, name, now }: { userId: string; name: string; now: Date }): Promise<void> => {
    if (!userId) throw new Error("acceptHostTerms needs the host's id");
    await getDb().transaction(async (tx) => {
      await rememberPerson(tx, { userId, name, now });
      await recordHostTerms(tx, { userId, now });
    });
  },
);
