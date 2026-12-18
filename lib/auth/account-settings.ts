import "server-only";
import { getAuth } from "@/lib/auth/server";
import { forgetCachedSession } from "@/lib/auth/session-cache";

/** What a Neon Auth account change returned: done, or Neon's error code and HTTP status. */
export type AccountChange = { ok: true } | { ok: false; code?: string; status?: number };

type NeonResult = { error: { code?: string; status?: number } | null };

function toChange({ error }: NeonResult): AccountChange {
  return error ? { ok: false, code: error.code, status: error.status } : { ok: true };
}

/** Renames the signed-in person and drops the cached account so the header shows the new name. */
export async function renameAccount(name: string): Promise<AccountChange> {
  const change = toChange(await getAuth().updateUser({ name }));
  if (change.ok) await forgetCachedSession();
  return change;
}

/** Changes the password after checking the current one, and signs out every other device. */
export async function changeAccountPassword(currentPassword: string, newPassword: string): Promise<AccountChange> {
  return toChange(await getAuth().changePassword({ currentPassword, newPassword, revokeOtherSessions: true }));
}

/**
 * Deletes the signed-in person's Neon Auth account after checking their password, then drops
 * the cached account so no page treats them as signed in until the cache would have expired.
 */
export async function deleteAccount(password: string): Promise<AccountChange> {
  const change = toChange(await getAuth().deleteUser({ password }));
  if (change.ok) await forgetCachedSession();
  return change;
}
