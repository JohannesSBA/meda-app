import { NextResponse, type NextRequest } from "next/server";
import { getAuth, SIGN_IN_PATH } from "@/lib/auth/server";
import { signInPathFor } from "@/lib/auth/return-path";

/** To the sign-in page, with the page they asked for in the address. */
function sendToSignIn({ nextUrl }: NextRequest): NextResponse {
  return NextResponse.redirect(new URL(signInPathFor(SIGN_IN_PATH, `${nextUrl.pathname}${nextUrl.search}`), nextUrl.origin));
}

/**
 * Sends signed-out visitors to the sign-in page before any signed-in page renders. This is also
 * where a session is renewed and an ended one's cookie cleared, because pages can't write cookies.
 */
export default async function proxy(request: NextRequest) {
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
  // Pages that need an account. Everything else, like browsing events, stays public. Next reads
  // this statically, so it can't be built from SIGNED_IN_ROUTES; proxy.test.ts keeps them in step.
  matcher: [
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
