import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { readAuthConfig } from "@/lib/auth/config";
import { getDb } from "@/lib/db/client";
import { accounts, users } from "@/lib/db/schema";
import { checkLimit, giveBackTry } from "@/lib/limits/service";
import type { LimitAnswer } from "@/lib/limits/rules";
import { recordAccountEvent } from "@/lib/security-log/service";

/**
 * Keeps the real owner able to sign in while someone else guesses at their account (MED-42, what
 * OWASP calls device cookies). A browser that signed in before carries a signed cookie, and its
 * tries are counted on their own, so a stranger who uses up the tries for an email doesn't lock
 * out its owner. The cookie never signs anyone in: the password is still checked.
 *
 * The signature covers the email and the stored password hash, so the cookie works for that account
 * alone and stops working when the password changes.
 */
export const KNOWN_BROWSER_COOKIE = "meda_known_browser";
const MAX_AGE_SECONDS = 365 * 24 * 60 * 60;

async function sign(browserId: string, email: string): Promise<string | null> {
  const address = email.trim().toLowerCase();
  const [account] = await getDb()
    .select({ password: accounts.password })
    .from(accounts)
    .innerJoin(users, eq(users.id, accounts.userId))
    .where(and(eq(users.email, address), eq(accounts.providerId, "credential")));
  if (!account?.password) return null;
  return createHmac("sha256", readAuthConfig().secret).update(JSON.stringify(["known-browser", browserId, address, account.password])).digest("base64url");
}

/** Marks this browser as one the account was signed in from. Call only once the password or emailed code was right. */
export async function rememberBrowser(email: string): Promise<void> {
  if (!(await findKnownBrowser(email))) recordAccountEvent("new-device", { email });
  const browserId = randomBytes(16).toString("base64url");
  const signature = await sign(browserId, email);
  if (!signature) return;
  const jar = await cookies();
  jar.set(KNOWN_BROWSER_COOKIE, `${browserId}.${signature}`, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

/** This browser's id when the account was signed in from it before, else null. */
async function findKnownBrowser(email: string): Promise<string | null> {
  const [browserId, signature] = (await cookies()).get(KNOWN_BROWSER_COOKIE)?.value.split(".") ?? [];
  if (!browserId || !signature) return null;
  const expected = await sign(browserId, email);
  if (!expected) return null;
  const [given, right] = [Buffer.from(signature), Buffer.from(expected)];
  return given.length === right.length && timingSafeEqual(given, right) ? browserId : null;
}

/** The tries a signed-out visitor can make at an account. */
type SignedOutTry = "signIn" | "sendCode" | "useCode";
const KNOWN_BROWSER_LIMITS = { signIn: "signInKnownBrowser", sendCode: "sendCodeKnownBrowser", useCode: "useCodeKnownBrowser" } as const;

/**
 * Counts a signed-out visitor's try at an account, by this browser alone when it is known, else by
 * email and address. `giveBack` uncounts it: a right password shouldn't use up tries.
 */
export async function countSignedOutTry(kind: SignedOutTry, email: string): Promise<LimitAnswer & { giveBack: () => Promise<void> }> {
  const browser = await findKnownBrowser(email);
  if (browser) {
    const limit = KNOWN_BROWSER_LIMITS[kind];
    return { ...(await checkLimit(limit, { browser }, { email })), giveBack: () => giveBackTry(limit, { browser }) };
  }
  return { ...(await checkLimit(kind, { email })), giveBack: () => giveBackTry(kind, { email }) };
}
