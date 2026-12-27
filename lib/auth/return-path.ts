/**
 * Where to send someone after they sign in (issue #46). Client components import this, so it must
 * stay free of server-only code. Only paths on this site are accepted, so the `next` parameter
 * can't be used to send people to another site after they sign in.
 */

export const SIGN_IN_PATH = "/auth/sign-in";

/** The query parameter that carries the page to return to: /auth/sign-in?next=/my-events. */
export const RETURN_PARAM = "next";

const RETURN_PATH_MAX_LENGTH = 512;
const PLACEHOLDER_ORIGIN = "https://meda.invalid";
/** Pages that make no sense to come back to after signing in: the sign-in pages and APIs. */
const NEVER_RETURN_TO = ["/auth", "/api"];

/**
 * `value` as a path on this site (path, query and hash), or null when it isn't one: an absolute
 * or protocol-relative URL, a backslash trick, control characters, or a sign-in or API page.
 */
export function safeReturnPath(value: string | null | undefined): string | null {
  if (typeof value !== "string" || value.length === 0 || value.length > RETURN_PATH_MAX_LENGTH) return null;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/[\u0000-\u001f\u007f]/.test(value)) return null;

  let url: URL;
  try {
    url = new URL(value, PLACEHOLDER_ORIGIN);
  } catch {
    return null;
  }
  if (url.origin !== PLACEHOLDER_ORIGIN) return null;
  if (NEVER_RETURN_TO.some((prefix) => url.pathname === prefix || url.pathname.startsWith(`${prefix}/`))) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** An auth screen, such as the sign-in page, set to come back to `returnTo` when that is a safe path on this site. */
export function signInPathFor(signInPath: string, returnTo: string | null | undefined): string {
  const path = safeReturnPath(returnTo);
  return path ? `${signInPath}?${new URLSearchParams({ [RETURN_PARAM]: path })}` : signInPath;
}
