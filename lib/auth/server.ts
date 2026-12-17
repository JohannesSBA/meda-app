import "server-only";
import { createNeonAuth } from "@neon/auth/next/server";
import { connection } from "next/server";
import { readAuthConfig } from "@/lib/auth/config";

/** Where signed-out visitors are sent when they open a page that needs an account. */
export const SIGN_IN_PATH = "/auth/sign-in";
/** Where people land after signing in or creating an account. */
export const AFTER_SIGN_IN_PATH = "/account";

function createAuth() {
  const { baseUrl, cookieSecret } = readAuthConfig(process.env);
  return createNeonAuth({ baseUrl, cookies: { secret: cookieSecret } });
}

export type Auth = ReturnType<typeof createAuth>;

let auth: Auth | undefined;

/**
 * The app's only entry point to Neon Auth (Managed Better Auth). Created on first
 * use, so `npm run build` and CI don't need the auth environment variables.
 */
export function getAuth(): Auth {
  auth ??= createAuth();
  return auth;
}

/**
 * The signed-in person for this request, or null. Waits for a real request first,
 * so prerendering at build time never tries to reach Neon Auth.
 */
export async function getSignedInUser() {
  await connection();
  const { data } = await getAuth().getSession();
  return data?.user ?? null;
}
