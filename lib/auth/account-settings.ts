import "server-only";
import { getAuth } from "@/lib/auth/server";
import { deleteAuthUser, readNeonAdminConfig } from "@/lib/auth/neon-admin";
import { forgetCachedSession, forgetSession } from "@/lib/auth/session-cache";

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
 * Deletes the signed-in person's Neon Auth account after checking their password, then signs
 * this browser out.
 *
 * Neon Auth doesn't let people delete their own account (its delete-user answers 404), so the
 * server deletes it through Neon's management API. Neon has no way to only check a password, so
 * the check is a password change to the same password: it fails with Neon's usual wrong-password
 * error and changes nothing that matters. Throws when the deletion itself fails.
 */
export async function deleteAccount(userId: string, password: string): Promise<AccountChange> {
  const admin = readNeonAdminConfig(process.env);
  const check = toChange(
    await getAuth().changePassword({ currentPassword: password, newPassword: password, revokeOtherSessions: false }),
  );
  if (!check.ok) return check;
  await deleteAuthUser(admin, userId);
  await forgetSession();
  return { ok: true };
}
