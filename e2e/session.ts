import { createHmac, randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import type { BrowserContext } from "@playwright/test";
import { eq } from "drizzle-orm";
import { openTestDatabase } from "./database";

/** The secret playwright.config.ts gives the app under test. It only ever signs test sessions. */
export const E2E_AUTH_SECRET = "e2e-placeholder-auth-secret-0123456789";

const HOUR = 60 * 60 * 1000;
const WEEK = 7 * 24 * HOUR;

function signedCookie(name: string, value: string) {
  const signature = createHmac("sha256", E2E_AUTH_SECRET).update(value).digest("base64");
  return { name: `meda.${name}`, value: encodeURIComponent(`${value}.${signature}`), domain: "localhost", path: "/", httpOnly: true, sameSite: "Lax" as const };
}

type Person = {
  id?: string;
  name: string;
  /** Give one only when the test is about it: two people can't have the same. */
  email?: string;
  image?: string | null;
  /** An admin's id: signs in as if that admin were viewing Meda as this person (issue #80). */
  impersonatedBy?: string | null;
  /** Give one when the test types it; without it the account has none. */
  password?: string;
  /** Hours since they signed in, when it matters that their password was typed a while ago (MED-45). */
  hoursAgo?: number;
};

/**
 * Signs the visitor in without the form: writes the account and a real session to the e2e
 * database, and gives the browser the cookie the app would have set. Returns the account.
 */
export async function signInAs(context: BrowserContext, { id = randomUUID(), name, email = `${id}@example.com`, image = null, impersonatedBy = null, password, hoursAgo = 0 }: Person) {
  const database = openTestDatabase();
  const { accounts, users, sessions } = database.schema;
  const token = randomUUID();
  try {
    const { db } = database;
    if (impersonatedBy) await db.insert(users).values({ id: impersonatedBy, name: "Admin", email: `${impersonatedBy}@example.com` }).onConflictDoNothing();
    const account = { name, email, image, emailVerified: true };
    await db.insert(users).values({ id, ...account }).onConflictDoUpdate({ target: users.id, set: account });
    if (password) {
      const credential = { password: await hashPassword(password) };
      await db.insert(accounts).values({ id, userId: id, providerId: "credential", accountId: id, ...credential }).onConflictDoUpdate({ target: accounts.id, set: credential });
    }
    await db.insert(sessions).values({ id: token, token, userId: id, impersonatedBy, createdAt: new Date(Date.now() - hoursAgo * HOUR), expiresAt: new Date(Date.now() + (impersonatedBy ? HOUR : WEEK)) });
  } finally {
    await database.close();
  }
  // Viewing as someone comes with a second cookie, which says not to renew the session.
  await context.addCookies([signedCookie("session_token", token), ...(impersonatedBy ? [signedCookie("dont_remember", "true")] : [])]);
  return { id, name, email };
}

/** How many browsers this person is signed in on. */
export async function countSessions(userId: string): Promise<number> {
  const database = openTestDatabase();
  try {
    return await database.db.$count(database.schema.sessions, eq(database.schema.sessions.userId, userId));
  } finally {
    await database.close();
  }
}
