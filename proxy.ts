import { NextResponse, type NextRequest } from "next/server";
import { getAuth, SIGN_IN_PATH } from "@/lib/auth/server";
import { signInPathFor } from "@/lib/auth/return-path";
import { featureEnabled } from "@/lib/feature-flags/service";
import { isLocale, LOCALE_COOKIE, localeFromAcceptLanguage } from "@/lib/i18n/locales";
import { clientAddress } from "@/lib/limits/address";
import { tooManyTriesPage, tooManyTriesResponse } from "@/lib/limits/answer";
import { AddressCounts, publicLimitFor } from "@/lib/limits/public";
import type { PublicLimitName } from "@/lib/limits/rules";
import { recordRefusal } from "@/lib/security-log/service";

/** To the sign-in page, with the page they asked for in the address. */
function sendToSignIn({ nextUrl }: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(signInPathFor(SIGN_IN_PATH, `${nextUrl.pathname}${nextUrl.search}`), nextUrl.origin));
}

const publicRequests = new AddressCounts();

/** Lets a public request through, or answers 429 when its address asked for too much. */
function limitPublicRequest(request: NextRequest, limit: PublicLimitName): Response {
  const isApi = request.nextUrl.pathname.startsWith("/api/");
  const isInApp = limit === "browse" && !isApi && request.headers.get("sec-fetch-dest") === "empty";
  const counted = isInApp ? "inApp" : limit;
  const answer = publicRequests.count(counted, clientAddress(request.headers), Date.now());
  if (answer.ok) return NextResponse.next();
  // Once a minute for each address, so an attack can't fill the database with its refusals.
  if (answer.isFirst) recordRefusal(counted);
  const chosen = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(chosen) ? chosen : localeFromAcceptLanguage(request.headers.get("accept-language"));
  const respond = isApi ? tooManyTriesResponse : tooManyTriesPage;
  return respond(answer.waitMinutes, locale);
}

/**
 * Limits public pages (lib/limits/public.ts), and sends signed-out visitors to the sign-in page
 * before any signed-in page renders. This is also where a session is renewed and an ended one's
 * cookie cleared, because pages can't write cookies.
 */
export default async function proxy(request: NextRequest) {
  const publicLimit = publicLimitFor(request.nextUrl.pathname);
  if (publicLimit) {
    const response = limitPublicRequest(request, publicLimit);
    // The landing page is prerendered, so only the proxy can keep it back while the public side is off (MED-59).
    const isLanding = response.ok && request.nextUrl.pathname === "/";
    return isLanding && !(await featureEnabled("public_marketplace")) ? NextResponse.redirect(new URL(SIGN_IN_PATH, request.nextUrl.origin)) : response;
  }
  const { response: session, headers } = await getAuth().api.getSession({ headers: request.headers, returnHeaders: true });
  const response = session ? NextResponse.next() : sendToSignIn(request);
  // A link loaded in the background may still carry the session an admin's "View as" or a new password
  // just ended. Clearing the cookie in that late answer would sign out the session that replaced it.
  const isBackground = request.headers.get("sec-fetch-dest") === "empty";
  if (!session && isBackground) return response;
  for (const cookie of headers.getSetCookie()) response.headers.append("set-cookie", cookie);
  return response;
}

export const config = {
  // Pages that need an account, and the public paths with a limit (publicLimitFor). Everything
  // else stays out of here. Next reads this statically, so it can't be built from
  // SIGNED_IN_ROUTES; proxy.test.ts keeps them in step.
  matcher: [
    "/",
    "/events",
    "/events/:eventId",
    "/people/:userId",
    "/api/events/:path*",
    "/api/people/:userId/events",
    "/api/payments/chapa/callback",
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
    "/auth/second-step/set-up/:path*",
  ],
};
