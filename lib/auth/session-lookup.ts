/** The account fields the app reads from a Neon Auth session. */
export type SessionUser = {
  id: string;
  name: string;
  email: string;
  image?: string | null;
  emailVerified?: boolean;
  createdAt: string | Date;
};

/**
 * Who is signed in, and, when a Meda admin is viewing Meda as them (issue #80), the admin's id:
 * Neon Auth's admin plugin marks such sessions with `impersonatedBy`.
 */
export type SignedInSession = { user: SessionUser; impersonatedBy: string | null };

/** Reads a get-session answer: null when there is no user. */
export function toSignedInSession(data: { user?: SessionUser | null; session?: { impersonatedBy?: string | null } | null } | null | undefined): SignedInSession | null {
  if (!data?.user) return null;
  return { user: data.user, impersonatedBy: data.session?.impersonatedBy ?? null };
}

/** Neon Auth's session cookie is `__Secure-neon-auth.session_token`; match its end so a renamed prefix still works. */
export const SESSION_COOKIE_SUFFIX = "neon-auth.session_token";

/** Keeps only the session token cookie(s) from a Cookie header: Neon needs nothing else to look the session up. */
export function sessionTokenCookies(cookieHeader: string): string {
  return cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.split("=")[0].endsWith(SESSION_COOKIE_SUFFIX))
    .join("; ");
}

/**
 * Asks Neon Auth who the session token belongs to, bypassing every cache, and ignores any
 * cookies Neon sends back. The SDK's getSession writes those cookies, which Next only allows in
 * a Server Action or Route Handler, so it throws while a page renders (for example when the
 * token has been revoked and Neon clears it). This lookup is safe to call during a render.
 * Returns null when there is no valid session; throws when Neon can't be reached or fails.
 */
export async function lookUpSession(
  { baseUrl, cookieHeader, origin }: { baseUrl: string; cookieHeader: string; origin: string },
  fetchImpl: typeof fetch = fetch,
): Promise<SignedInSession | null> {
  const cookie = sessionTokenCookies(cookieHeader);
  if (!cookie) return null;

  const url = new URL("get-session", baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`);
  url.searchParams.set("disableCookieCache", "true");
  const response = await fetchImpl(url, {
    headers: { Cookie: cookie, Origin: origin, "x-neon-auth-proxy": "nextjs" },
    cache: "no-store",
  });
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) throw new Error(`Neon Auth get-session failed with HTTP ${response.status}`);
  const body = (await response.json()) as Parameters<typeof toSignedInSession>[0];
  return toSignedInSession(body);
}
