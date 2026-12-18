import "server-only";
import { getAuth } from "@/lib/auth/server";
import { forgetCachedSession } from "@/lib/auth/session-cache";

export type AccountUpdateResult = { ok: true } | { ok: false; code?: string; status?: number };

/**
 * Points the signed-in person's account picture at `image` (null removes it), through Neon Auth,
 * and drops the cached copy of the account so the header shows the new picture straight away.
 */
export async function setAccountImage(image: string | null): Promise<AccountUpdateResult> {
  const { error } = await getAuth().updateUser({ image });
  if (error) return { ok: false, code: error.code, status: error.status };
  await forgetCachedSession();
  return { ok: true };
}
