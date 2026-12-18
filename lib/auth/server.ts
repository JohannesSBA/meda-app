import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { readAuthConfig } from "@/lib/auth/config";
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

/**
 * The signed-in person for this request, or null. Waits for a real request first,
 * so prerendering at build time never tries to reach Neon Auth.
 */
export async function getSignedInUser() {
  await connection();
  const { data } = await getAuth().getSession();
  return data?.user ?? null;
}

/** Neon Auth's session cookie is `__Secure-neon-auth.session_token`; match its end so a renamed prefix still works. */
const SESSION_COOKIE_SUFFIX = "neon-auth.session_token";

/**
 * True when the browser sent a Neon Auth session cookie. Lets public screens such as sign-in
 * skip the call to Neon Auth for visitors who can't be signed in (getSession always asks
 * upstream when the cookie is missing).
 */
export async function hasSessionCookie(): Promise<boolean> {
  const jar = await cookies();
  return jar.getAll().some(({ name }) => name.endsWith(SESSION_COOKIE_SUFFIX));
}
