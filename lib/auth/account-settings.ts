import "server-only";
import { headers } from "next/headers";
import { isAttemptAllowed } from "@/lib/auth/attempts";
import { callAuth, type AuthCall } from "@/lib/auth/call";
import { TOO_MANY_TRIES } from "@/lib/auth/forms";
import { getAuth } from "@/lib/auth/server";
import type { SessionUser } from "@/lib/auth/session";

export async function renameAccount(name: string): Promise<AuthCall> {
  return callAuth(getAuth().api.updateUser({ body: { name }, headers: await headers() }));
}

/** Points the signed-in person's account at the picture at `image`; null goes back to initials. */
export async function setAccountImage(image: string | null): Promise<AuthCall> {
  return callAuth(getAuth().api.updateUser({ body: { image }, headers: await headers() }));
}

/** Changes the password after checking the current one, and signs out every other device. */
export async function changeAccountPassword(user: SessionUser, passwords: { currentPassword: string; newPassword: string }): Promise<AuthCall> {
  if (!(await isAttemptAllowed("confirmPassword", user.email))) return { ok: false, code: TOO_MANY_TRIES };
  return callAuth(getAuth().api.changePassword({ body: { ...passwords, revokeOtherSessions: true }, headers: await headers() }));
}

/** Whether `password` is the signed-in person's own, for a step that can't be undone. */
export async function confirmPassword(user: SessionUser, password: string): Promise<AuthCall> {
  if (!(await isAttemptAllowed("confirmPassword", user.email))) return { ok: false, code: TOO_MANY_TRIES };
  return callAuth(getAuth().api.verifyPassword({ body: { password }, headers: await headers() }));
}

/** Ends this browser's session and clears its cookies. */
export async function signOut(): Promise<AuthCall> {
  return callAuth(getAuth().api.signOut({ headers: await headers() }));
}
