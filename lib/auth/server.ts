import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { cookies, headers } from "next/headers";
import { connection } from "next/server";
import { isAccountShutOut } from "@/lib/admin/ban-check";
import { readAuthConfig } from "@/lib/auth/config";
import { lookUpSession, SESSION_COOKIE_SUFFIX, toSignedInSession, type SessionUser, type SignedInSession } from "@/lib/auth/session-lookup";
import { wasCachedSessionForgotten } from "@/lib/auth/session-cache";
import { synchronizeAuthProfile } from "@/lib/people/service";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

/** Where signed-out visitors are sent when they open a page that needs an account. */
export const SIGN_IN_PATH = "/auth/sign-in";
/** Where people land after signing in or creating an account. */
export const AFTER_SIGN_IN_PATH = SIGNED_IN_ROUTES.dashboard;
export const SIGN_UP_PATH = "/auth/sign-up";
export const VERIFY_EMAIL_PATH = "/auth/verify-email";
export const FORGOT_PASSWORD_PATH = "/auth/forgot-password";
export const RESET_PASSWORD_PATH = "/auth/reset-password";
/** Sign-in with a "password changed" note. */
export const PASSWORD_CHANGED_PATH = "/auth/sign-in?password=changed";

function createAuth() {
  const { baseUrl, cookieSecret } = readAuthConfig(process.env);
  return createNeonAuth({ baseUrl, cookies: { secret: cookieSecret } });
}

export type Auth = ReturnType<typeof createAuth>;

let auth: Auth | undefined;

/**
 * The app's only entry point to Neon Auth (Managed Better Auth). Created on first
 * use, so `npm run build` and CI don't need the auth environment variables.
 */
export function getAuth(): Auth {
  auth ??= createAuth();
  return auth;
}

/** Next's message when code tries to set a cookie while a page renders. */
const READ_ONLY_COOKIES = "Cookies can only be modified in a Server Action or Route Handler";

function isReadOnlyCookiesError(error: unknown): boolean {
  return error instanceof Error && error.message.startsWith(READ_ONLY_COOKIES);
}

/** Asks Neon directly, without the SDK's cookie writes, so it works while a page renders. */
async function lookUpSessionNow(): Promise<SignedInSession | null> {
  const requestHeaders = await headers();
  return lookUpSession({
    baseUrl: readAuthConfig(process.env).baseUrl,
    cookieHeader: requestHeaders.get("cookie") ?? "",
    // Same origin rule as the SDK's own request context.
    origin: requestHeaders.get("origin") || requestHeaders.get("referer")?.split("/").slice(0, 3).join("/") || "",
  });
}

/**
 * The signed-in person for this request, or null. Waits for a real request first,
 * so prerendering at build time never tries to reach Neon Auth.
 *
 * Normally the SDK answers from its signed cookie cache. Two cases go to Neon directly instead:
 * - this request just dropped the cache after a name or picture change (the SDK would still read
 *   the old copy from the request headers while `refresh()` re-renders the page);
 * - the SDK had to ask Neon and Neon wanted to set cookies, which a render can't do (a revoked
 *   session on a page proxy.ts doesn't cover, such as sign-in).
 * A person a Meda admin banned or deleted counts as signed out.
 */
export async function getSignedInUser(): Promise<SessionUser | null> {
  return (await getSignedInSession())?.user ?? null;
}

/**
 * Like getSignedInUser, with the session's `impersonatedBy`: the admin's id while a Meda admin
 * views Meda as this person (issue #80), else null.
 */
export async function getSignedInSession(): Promise<SignedInSession | null> {
  await connection();
  // No session cookie means nobody can be signed in. Skip Neon Auth, which getSession would ask
  // on every request: public screens (event browsing) get many signed-out visitors.
  if (!(await hasSessionCookie())) return null;
  const session = await lookUpSignedInSession();
  // Neon revokes a banned person's sessions, but the SDK's signed cookie cache can still vouch
  // for them for a few minutes, so Meda's own record of bans and admin deletions has the last word (issue #80).
  if (session && (await isAccountShutOut(session.user.id))) return null;
  if (session) await synchronizeAuthProfile(session.user);
  return session;
}

async function lookUpSignedInSession(): Promise<SignedInSession | null> {
  if (await wasCachedSessionForgotten()) return lookUpSessionNow();
  try {
    const { data } = await getAuth().getSession();
    return toSignedInSession(data);
  } catch (error) {
    if (!isReadOnlyCookiesError(error)) throw error;
    return lookUpSessionNow();
  }
}

/**
 * True when the browser sent a Neon Auth session cookie. Lets public screens such as sign-in
 * skip the call to Neon Auth for visitors who can't be signed in (getSession always asks
 * upstream when the cookie is missing).
 */
export async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  return jar.getAll().some(({ name }) => name.endsWith(SESSION_COOKIE_SUFFIX));
}
