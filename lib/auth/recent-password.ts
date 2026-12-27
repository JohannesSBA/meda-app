import "server-only";
import { eq } from "drizzle-orm";
import { confirmPassword } from "@/lib/auth/account-settings";
import type { AuthCall } from "@/lib/auth/call";
import { getSignedInSession } from "@/lib/auth/server";
import type { SignedInSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { sessions } from "@/lib/db/schema";

/** How long a typed password covers an admin's money and account steps before Meda asks again (MED-45). */
export const RECENT_PASSWORD_MINUTES = 15;

/** Whether the password was typed in this session recently enough. Never while viewing as someone. */
export function isPasswordRecent({ passwordTypedAt, impersonatedBy }: Pick<SignedInSession, "passwordTypedAt" | "impersonatedBy">, now: Date): boolean {
  if (impersonatedBy) return false;
  return now.getTime() - passwordTypedAt.getTime() < RECENT_PASSWORD_MINUTES * 60 * 1000;
}

/** Whether this visitor typed their password recently. An unlocked phone alone must not be enough to move money. */
export async function hasRecentPassword(now: Date): Promise<boolean> {
  const session = await getSignedInSession();
  return session !== null && isPasswordRecent(session, now);
}

/** Checks the password and, when it's right, remembers when it was typed for this session only. */
export async function confirmRecentPassword(session: SignedInSession, password: string, now: Date): Promise<AuthCall> {
  if (session.impersonatedBy) throw new Error("An admin viewing as someone can't confirm that person's password");
  const confirmed = await confirmPassword(session.user, password);
  if (confirmed.ok) await getDb().update(sessions).set({ passwordConfirmedAt: now }).where(eq(sessions.id, session.id));
  return confirmed;
}
