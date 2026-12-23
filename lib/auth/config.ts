import { readAppUrl } from "@/lib/app-url";

/** Shortest secret Meda accepts for signing session cookies and hashing codes. */
const MIN_SECRET_LENGTH = 32;

export type AuthConfig = {
  /** Meda's own address. Over https the session cookie is only ever sent over https. */
  appUrl: string;
  secret: string;
};

/** Reads the sign-in settings and fails early, saying how to fix it, when the secret is missing or short. */
export function readAuthConfig(env: Readonly<Record<string, string | undefined>> = process.env): AuthConfig {
  const secret = env.BETTER_AUTH_SECRET?.trim();
  if (!secret) throw new Error("BETTER_AUTH_SECRET is not set. Generate one with `openssl rand -base64 32` and add it to .env.");
  if (secret.length < MIN_SECRET_LENGTH) throw new Error(`BETTER_AUTH_SECRET must be at least ${MIN_SECRET_LENGTH} characters long.`);
  return { appUrl: readAppUrl(env), secret };
}
