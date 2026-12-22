import { NextResponse, type NextRequest } from "next/server";
import { getAuth, SIGN_IN_PATH, SIGN_UP_PATH } from "@/lib/auth/server";
import {
  RETURN_COOKIE,
  RETURN_COOKIE_MAX_AGE_SECONDS,
  RETURN_PARAM,
  safeReturnPath,
} from "@/lib/auth/return-path";

const RETURN_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: RETURN_COOKIE_MAX_AGE_SECONDS,
} as const;

/**
 * On the sign-in and sign-up pages: remembers the page in `?next=` (when it is a path on this site)
 * so the sign-in actions can return there, even across sign-up's emailed code. A visit without one
 * leaves the cookie alone: the pages link to each other, and Next prefetches those links, so
 * clearing it here would lose the path before the person signs in. It expires after 15 minutes
 * and is used once (lib/auth/return-cookie.ts).
 */
function rememberReturnPath(request: NextRequest): NextResponse {
  const response = NextResponse.next();
  const path = safeReturnPath(request.nextUrl.searchParams.get(RETURN_PARAM));
  if (path) response.cookies.set(RETURN_COOKIE, path, RETURN_COOKIE_OPTIONS);
  return response;
}

/** When Neon Auth sends a signed-out visitor to sign in, adds the page they asked for as `?next=`. */
function addReturnPath(response: Response, request: NextRequest): Response {
  const location = response.headers.get("location");
  if (!location) return response;
  const sent = new URL(location, request.url);
  if (sent.origin !== request.nextUrl.origin || sent.pathname !== SIGN_IN_PATH) return response;

  const path = safeReturnPath(`${request.nextUrl.pathname}${request.nextUrl.search}`);
  if (!path) return response;
  // A clean sign-in URL: Neon Auth copies the page's own query (like ?page=2) onto it.
  const target = new URL(SIGN_IN_PATH, request.nextUrl.origin);
  target.searchParams.set(RETURN_PARAM, path);
  const redirect = NextResponse.redirect(target, response.status);
  redirect.cookies.set(RETURN_COOKIE, path, RETURN_COOKIE_OPTIONS);
  // Keep any cookies Neon Auth set or cleared on the way (an expired session, for example). Appended
  // after cookies.set, which rewrites the set-cookie header from its own list.
  for (const cookie of response.headers.getSetCookie()) redirect.headers.append("set-cookie", cookie);
  return redirect;
}

/** Sends signed-out visitors to the sign-in page before any signed-in page renders, remembering where they were going. */
export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === SIGN_IN_PATH || pathname === SIGN_UP_PATH) return rememberReturnPath(request);
  const response = await getAuth().middleware({ loginUrl: SIGN_IN_PATH })(request);
  return addReturnPath(response, request);
}

export const config = {
  // Pages that need an account, plus sign-in and sign-up to remember where to return. Everything
  // else, like browsing events, stays public. Next reads this statically, so it can't be built
  // from SIGNED_IN_ROUTES; proxy.test.ts keeps them in step.
  matcher: [
    "/auth/sign-in",
    "/auth/sign-up",
    "/dashboard/:path*",
    "/my-events/:path*",
    "/my-groups/:path*",
    "/profile/:path*",
    "/settings/:path*",
    "/notifications/:path*",
    "/events/new/:path*",
    "/events/:eventId/check-in",
    "/events/:eventId/manage",
    "/tickets/:path*",
    "/join/:path*",
    "/partner/:path*",
  ],
};
