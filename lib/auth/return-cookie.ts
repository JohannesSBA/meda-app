import "server-only";
import { cookies } from "next/headers";
import { RETURN_PARAM, safeReturnPath } from "@/lib/auth/return-path";

/** Carries the page to return to across the emailed code, which spans several requests. */
const RETURN_COOKIE = "meda-return-to";
/** A return path older than this is forgotten: someone who wandered off starts fresh. */
const MAX_AGE_SECONDS = 15 * 60;

/**
 * Remembers the page an auth form was sent with, when it is a path on this site. Only a sent form
 * writes the cookie: Next loads links ahead of time, so writing it when a page is requested would
 * remember pages nobody opened (MED-52).
 */
export async function rememberReturnPath(formData: FormData): Promise<void> {
  const value = formData.get(RETURN_PARAM);
  const path = safeReturnPath(typeof value === "string" ? value : null);
  if (!path) return;
  (await cookies()).set(RETURN_COOKIE, path, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** The remembered page, kept for later: the code screen names the invite someone came from (MED-85). */
export async function readReturnPath(): Promise<string | null> {
  return safeReturnPath((await cookies()).get(RETURN_COOKIE)?.value);
}

/** The remembered page to go to after signing in, or `fallback`. Forgets it, so it is used once. */
export async function takeReturnPath(fallback: string): Promise<string> {
  const jar = await cookies();
  const remembered = safeReturnPath(jar.get(RETURN_COOKIE)?.value);
  if (jar.has(RETURN_COOKIE)) jar.delete(RETURN_COOKIE);
  return remembered ?? fallback;
}
