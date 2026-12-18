import type { NextRequest } from "next/server";
import { getAuth, SIGN_IN_PATH } from "@/lib/auth/server";

/** Sends signed-out visitors to the sign-in page before any signed-in page renders. */
export default function proxy(request: NextRequest) {
  return getAuth().middleware({ loginUrl: SIGN_IN_PATH })(request);
}

export const config = {
  // Only pages that need an account. Everything else, like browsing events, stays public.
  // Next reads this statically, so it can't be built from SIGNED_IN_ROUTES; proxy.test.ts keeps them in step.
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
  ],
};
