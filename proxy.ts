import { NextResponse, type NextRequest } from "next/server";
import { getAuth, SIGN_IN_PATH, SIGN_UP_PATH } from "@/lib/auth/server";
import {
  RETURN_COOKIE,
  RETURN_COOKIE_MAX_AGE_SECONDS,
  RETURN_PARAM,
  safeReturnPath,
} from "@/lib/auth/return-path";
import { isLocale, LOCALE_COOKIE, localeFromAcceptLanguage } from "@/lib/i18n/locales";
import { clientAddress } from "@/lib/limits/address";
import { tooManyTriesPage, tooManyTriesResponse } from "@/lib/limits/answer";
import { AddressCounts, publicLimitFor } from "@/lib/limits/public";
import type { PublicLimitName } from "@/lib/limits/rules";
import { recordRefusal } from "@/lib/security-log/service";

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

/** To the sign-in page, remembering the page they asked for. */
function sendToSignIn(request: NextRequest): NextResponse {
  const target = new URL(SIGN_IN_PATH, request.nextUrl.origin);
  const path = safeReturnPath(`${request.nextUrl.pathname}${request.nextUrl.search}`);
  if (path) target.searchParams.set(RETURN_PARAM, path);
  const redirect = NextResponse.redirect(target);
  if (path) redirect.cookies.set(RETURN_COOKIE, path, RETURN_COOKIE_OPTIONS);
  return redirect;
}

const publicRequests = new AddressCounts();

/** Lets a public request through, or answers 429 when its address asked for too much. */
function limitPublicRequest(request: NextRequest, limit: PublicLimitName): Response {
  const isPrefetch = limit === "browse" && request.headers.has("next-router-prefetch");
  const counted = isPrefetch ? "prefetch" : limit;
  const answer = publicRequests.count(counted, clientAddress(request.headers), Date.now());
  if (answer.ok) return NextResponse.next();
  // Once a minute for each address, so an attack can't fill the database with its refusals.
  if (answer.isFirst) recordRefusal(counted);
  const chosen = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(chosen) ? chosen : localeFromAcceptLanguage(request.headers.get("accept-language"));
  const respond = request.nextUrl.pathname.startsWith("/api/") ? tooManyTriesResponse : tooManyTriesPage;
  return respond(answer.waitMinutes, locale);
}

/**
 * Limits public pages (lib/limits/public.ts), and sends signed-out visitors to the sign-in page before any signed-in page renders. This is also
 * where a session is renewed and an ended one's cookie cleared, because pages can't write cookies.
 */
export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const publicLimit = publicLimitFor(pathname);
  if (publicLimit) return limitPublicRequest(request, publicLimit);
  if (pathname === SIGN_IN_PATH || pathname === SIGN_UP_PATH) return rememberReturnPath(request);
  const { response: session, headers } = await getAuth().api.getSession({ headers: request.headers, returnHeaders: true });
  const response = session ? NextResponse.next() : sendToSignIn(request);
  // Appended after cookies.set, which rewrites the set-cookie header from its own list.
  for (const cookie of headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}

export const config = {
  // Pages that need an account, sign-in and sign-up to remember where to return, and the public
  // paths with a limit (publicLimitFor). Everything else stays out of here. Next reads this statically, so it can't be built
  // from SIGNED_IN_ROUTES; proxy.test.ts keeps them in step.
  matcher: [
    "/events",
    "/events/:eventId",
    "/people/:userId",
    "/api/events/:path*",
    "/api/people/:userId/events",
    "/api/payments/chapa/callback",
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
