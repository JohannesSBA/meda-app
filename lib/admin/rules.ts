/**
 * Legacy admin ids for the explicit one-time MED-6 bootstrap only. Runtime authorization reads
 * user_profiles.is_admin; changing this environment variable never grants runtime access.
 */
type Env = Record<string, string | undefined>;

export function readAdminIds(env: Env = process.env): ReadonlySet<string> {
  return new Set((env.ADMIN_USER_IDS ?? "").split(/[\s,]+/).filter(Boolean));
}

/** Everything an admin can do that goes in the audit log (issue #80). */
export const ADMIN_ACTIONS = [
  "ban",
  "unban",
  "delete_account",
  "delete_event",
  "verify_group",
  "unverify_group",
  "impersonate_start",
  "impersonate_stop",
  "release_payout",
  "stop_payout",
  "lift_host_caps",
  "restore_host_caps",
  "approve_split_payouts",
  "revoke_split_payouts",
  "dismiss_reports",
  "clear_review",
  "create_partner",
  "edit_partner",
  "record_partner_payment",
  "pause_partner",
  "resume_partner",
  "invite_partner_owner",
] as const;
export type AdminAction = (typeof ADMIN_ACTIONS)[number];

/** What an admin action was done to. */
export const ADMIN_TARGETS = ["account", "event", "group", "organization"] as const;
export type AdminTarget = (typeof ADMIN_TARGETS)[number];

/** Longest reason an admin can give for a ban or a deletion. */
export const ADMIN_REASON_MAX = 500;

/** The reason an admin typed, trimmed, or null when it is empty or too long. */
export function parseAdminReason(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const reason = raw.trim();
  return reason.length > 0 && reason.length <= ADMIN_REASON_MAX ? reason : null;
}

/**
 * Whether the admin typed the name of what they are deleting. Deleting can't be undone, so the
 * admin types the account's name or the event's title first (outer spaces and case don't count).
 */
export function confirmsName(typed: unknown, expected: string): boolean {
  if (typeof typed !== "string") return false;
  const want = expected.trim().toLowerCase();
  return want.length > 0 && typed.trim().toLowerCase() === want;
}

/** Why an admin can't ban or delete an account, before anything is looked up. */
export type AccountActionRefusal = "self" | "admin";

/** Pure target-account protection; callers read targetIsAdmin from the database. */
export function decideAccountAction(
  { adminId, targetId, targetIsAdmin }: { adminId: string; targetId: string; targetIsAdmin: boolean },
): { ok: true } | { ok: false; reason: AccountActionRefusal } {
  if (adminId === targetId) return { ok: false, reason: "self" };
  if (targetIsAdmin) return { ok: false, reason: "admin" };
  return { ok: true };
}
