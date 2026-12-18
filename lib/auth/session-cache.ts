import "server-only";
import { cookies } from "next/headers";

/** Neon Auth caches the signed-in user in `__Secure-neon-auth.local.session_data`; match its end in case the prefix changes. */
const SESSION_DATA_COOKIE_SUFFIX = "neon-auth.local.session_data";

/**
 * Drops Neon Auth's cached copy of the signed-in user after their account changes (name,
 * picture), so the next request reads the fresh account instead of the old copy. The session
 * itself stays: proxy.ts mints a new cache from the session token on the next page.
 */
export async function forgetCachedSession(): Promise<void> {
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (name.endsWith(SESSION_DATA_COOKIE_SUFFIX)) {
      jar.set(name, "", { maxAge: 0, path: "/", secure: true, httpOnly: true, sameSite: "lax" });
    }
  }
}

/** Every Neon Auth cookie (session token, cached user, …) has this in its name. */
const NEON_AUTH_COOKIE_MARK = "neon-auth.";

/** Signs this browser out by expiring every Neon Auth cookie, for when the account itself is gone. */
export async function forgetSession(): Promise<void> {
  const jar = await cookies();
  for (const { name } of jar.getAll()) {
    if (name.includes(NEON_AUTH_COOKIE_MARK)) {
      jar.set(name, "", { maxAge: 0, path: "/", secure: true, httpOnly: true, sameSite: "lax" });
    }
  }
}

/**
 * True when this request has just dropped the cached user (see forgetCachedSession). Neon Auth
 * reads the cache from the incoming request headers, which still carry the old copy while a
 * Server Action re-renders the page with `refresh()`, so callers must skip the cache then.
 */
export async function wasCachedSessionForgotten(): Promise<boolean> {
  const jar = await cookies();
  return jar.getAll().some(({ name, value }) => name.endsWith(SESSION_DATA_COOKIE_SUFFIX) && value === "");
}
