import type { NextRequest } from "next/server";
import { getAuth, SIGN_IN_PATH } from "@/lib/auth/server";

/** Sends signed-out visitors to the sign-in page before any account page renders. */
export default function proxy(request: NextRequest) {
  return getAuth().middleware({ loginUrl: SIGN_IN_PATH })(request);
}

export const config = {
  // Only pages that need an account. Everything else, like browsing events, stays public.
  matcher: ["/account/:path*"],
};
