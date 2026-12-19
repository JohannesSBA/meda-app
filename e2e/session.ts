import { createHmac } from "node:crypto";
import type { BrowserContext } from "@playwright/test";

// The same secret playwright.config.ts gives the app under test.
const COOKIE_SECRET = process.env.NEON_AUTH_COOKIE_SECRET ?? "e2e-placeholder-cookie-secret-0123456789";

function base64url(value: string | Buffer): string {
  return Buffer.from(value).toString("base64url");
}

/**
 * Signs the visitor in without Neon Auth: Neon's SDK trusts a session_data cookie signed with
 * the app's cookie secret (HS256 JWT) as long as a session_token cookie is present, so the
 * test mints both. Nothing here reaches the network.
 */
export async function signInAs(
  context: BrowserContext,
  {
    id = "e2e-user",
    impersonatedBy = null,
    ...user
  }: {
    id?: string;
    name: string;
    email: string;
    image?: string | null;
    /** An admin's id: signs in as if that admin were viewing Meda as this person (issue #80). */
    impersonatedBy?: string | null;
  },
) {
  const now = new Date();
  const expires = new Date(now.getTime() + 5 * 60 * 1000);
  const payload = {
    session: { id: "e2e-session", userId: id, token: "e2e", expiresAt: expires, createdAt: now, updatedAt: now, impersonatedBy },
    user: { id, image: null, ...user, emailVerified: true, createdAt: now, updatedAt: now },
    iat: Math.floor(now.getTime() / 1000),
    exp: Math.floor(expires.getTime() / 1000),
    sub: id,
  };
  const unsigned = `${base64url(JSON.stringify({ alg: "HS256", typ: "JWT" }))}.${base64url(JSON.stringify(payload))}`;
  const signature = createHmac("sha256", COOKIE_SECRET).update(unsigned).digest("base64url");

  const cookie = { domain: "localhost", path: "/", httpOnly: true, secure: true, sameSite: "Lax" as const };
  await context.addCookies([
    { ...cookie, name: "__Secure-neon-auth.session_token", value: "e2e-token" },
    { ...cookie, name: "__Secure-neon-auth.local.session_data", value: `${unsigned}.${signature}` },
  ]);
}
