import "server-only";
import { cookies } from "next/headers";
import { RETURN_COOKIE, safeReturnPath } from "@/lib/auth/return-path";

/**
 * The page to go to after signing in: the one the proxy remembered when it sent the person to
 * sign in (lib/auth/return-path.ts), or `fallback`. Forgets it, so it is used once.
 */
export async function takeReturnPath(fallback: string): Promise<string> {
  const jar = await cookies();
  const remembered = safeReturnPath(jar.get(RETURN_COOKIE)?.value);
  if (jar.has(RETURN_COOKIE)) jar.delete(RETURN_COOKIE);
  return remembered ?? fallback;
}
