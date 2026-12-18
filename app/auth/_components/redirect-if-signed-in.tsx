import { redirect } from "next/navigation";
import { AFTER_SIGN_IN_PATH, getSignedInUser, hasSessionCookie } from "@/lib/auth/server";

/**
 * Sends people who are already signed in straight to their dashboard instead of showing
 * them a sign-in form or the public landing page again. Render it inside <Suspense> so the rest of the page stays static.
 */
export async function RedirectIfSignedIn() {
  if (!(await hasSessionCookie())) return null;
  const user = await getSignedInUser();
  if (user) redirect(AFTER_SIGN_IN_PATH);
  return null;
}
