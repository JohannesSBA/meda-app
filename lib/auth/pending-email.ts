import "server-only";
import { cookies } from "next/headers";

/**
 * Remembers which email is waiting for a code (account confirmation or password reset)
 * between two auth screens, without putting the address in the URL where it would end up
 * in browser history, logs and Referer headers.
 *
 * The cookie isn't signed: it only says which address the next code is for, and the code
 * itself is the proof. Someone who edits it can only try codes for an address they choose,
 * and those are limited (lib/auth/known-browser.ts).
 */
export type PendingPurpose = "verify-email" | "reset-password";

const COOKIE_NAMES: Record<PendingPurpose, string> = {
  "verify-email": "meda_pending_verification",
  "reset-password": "meda_pending_reset",
};

/** Codes expire after 5 minutes; the cookie outlives that so "send a new code" still works. */
const MAX_AGE_SECONDS = 30 * 60;

export async function rememberPendingEmail(purpose: PendingPurpose, email: string): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE_NAMES[purpose], email, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/auth",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function readPendingEmail(purpose: PendingPurpose): Promise<string | null> {
  const jar = await cookies();
  return jar.get(COOKIE_NAMES[purpose])?.value ?? null;
}

export async function forgetPendingEmail(purpose: PendingPurpose): Promise<void> {
  const jar = await cookies();
  jar.delete({ name: COOKIE_NAMES[purpose], path: "/auth" });
}
