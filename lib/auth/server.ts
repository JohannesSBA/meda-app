import "server-only";
import { cookies } from "next/headers";
import { after, connection } from "next/server";
import { isBanned } from "@/lib/admin/queries";
import { emailCode } from "@/lib/auth/code-emails";
import { readAuthConfig } from "@/lib/auth/config";
import { COOKIE_PREFIX, createAuth, type Auth } from "@/lib/auth/create-auth";
import type { SessionUser, SignedInSession } from "@/lib/auth/session";
import { getDb } from "@/lib/db/client";
import { isDueToNote, noteSeen } from "@/lib/devices/queries";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

/** Where signed-out visitors are sent when they open a page that needs an account. */
export const SIGN_IN_PATH = "/auth/sign-in";
/** Where people land after signing in or creating an account. */
export const AFTER_SIGN_IN_PATH = SIGNED_IN_ROUTES.dashboard;
export const SIGN_UP_PATH = "/auth/sign-up";
export const VERIFY_EMAIL_PATH = "/auth/verify-email";
export const FORGOT_PASSWORD_PATH = "/auth/forgot-password";
export const RESET_PASSWORD_PATH = "/auth/reset-password";
/** The code after the password, for people who turned the second step on (MED-44). */
export const SECOND_STEP_PATH = "/auth/second-step";
/** Where a signed-in person turns the second step on, or changes it. */
export const SECOND_STEP_SETUP_PATH = "/auth/second-step/set-up";
/** Sign-in with a "password changed" note. */
export const PASSWORD_CHANGED_PATH = "/auth/sign-in?password=changed";

let auth: Auth | undefined;

/** The app's only entry point to sign-in. Created on first use, so builds don't need its settings. */
export function getAuth(): Auth {
  auth ??= createAuth({ db: getDb(), config: readAuthConfig(), sendCode: emailCode, runAfterResponse: (task) => after(task) });
  return auth;
}

/** The signed-in person for this request, or null. */
export async function getSignedInUser(): Promise<SessionUser | null> {
  return (await getSignedInSession())?.user ?? null;
}

/**
 * Like getSignedInUser, with the admin's id while a Meda admin views Meda as this person (issue
 * #80). Read from the database every time, so signing out, a new password or a ban counts at once.
 * Waits for a real request first, so prerendering at build time never reaches for the database.
 */
export async function getSignedInSession(): Promise<SignedInSession | null> {
  await connection();
  if (!(await hasSessionCookie())) return null;
  // Pages can't write cookies, so only proxy.ts renews sessions.
  const found = await getAuth().api.getSession({ headers: await sessionHeaders(), query: { disableRefresh: true } });
  if (!found) return null;
  // Banning ends a person's sessions. This also stops one that began in the same moment.
  if (await isBanned(getDb(), found.user.id)) return null;
  const { id, impersonatedBy, passwordConfirmedAt, createdAt, lastSeenAt } = found.session;
  // An admin viewing Meda as someone isn't that person using it.
  if (!impersonatedBy && lastSeenAt && isDueToNote(lastSeenAt, new Date())) after(() => noteSeen(getDb(), { sessionId: id, now: new Date() }));
  return { id, user: found.user, impersonatedBy: impersonatedBy ?? null, passwordTypedAt: passwordConfirmedAt ?? createdAt };
}

/**
 * The visitor's cookies, with any change this request made: after a new password the page is drawn
 * again in the same request, and the incoming headers still hold the session that just ended.
 */
async function sessionHeaders(): Promise<Headers> {
  const jar = await cookies();
  return new Headers({ cookie: jar.getAll().map(({ name, value }) => `${name}=${encodeURIComponent(value)}`).join("; ") });
}

/** Whether the browser sent a session cookie. Without one nobody can be signed in, which saves public pages a query. */
export async function hasSessionCookie(): Promise<boolean> {
  return (await cookies()).getAll().some(({ name }) => name.endsWith(`${COOKIE_PREFIX}.session_token`));
}
