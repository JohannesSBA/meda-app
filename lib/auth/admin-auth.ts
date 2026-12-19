import "server-only";
import { getAuth } from "@/lib/auth/server";
import type { AccountChange } from "@/lib/auth/account-settings";

type NeonResult = { error: { code?: string; status?: number } | null };

function toChange({ error }: NeonResult): AccountChange {
  return error ? { ok: false, code: error.code, status: error.status } : { ok: true };
}

/**
 * Bans a Neon Auth account (issue #80): Neon ends every session it has and refuses its sign-ins.
 * Neon's admin calls run as the signed-in admin, so their Neon Auth account needs Neon's `admin`
 * role (Neon Console, Auth, Users, Make admin); without it Neon answers 401 or 403.
 */
export async function banAuthUser(userId: string, reason: string): Promise<AccountChange> {
  return toChange(await getAuth().admin.banUser({ userId, banReason: reason }));
}

/** Lets a banned account sign in again. Same admin role rule as banAuthUser. */
export async function unbanAuthUser(userId: string): Promise<AccountChange> {
  return toChange(await getAuth().admin.unbanUser({ userId }));
}
