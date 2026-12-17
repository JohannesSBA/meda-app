/** Shortest cookie secret Neon Auth accepts for signing session cookies. */
export const MIN_COOKIE_SECRET_LENGTH = 32;

export type AuthConfig = {
  baseUrl: string;
  cookieSecret: string;
};

/**
 * Reads Neon Auth settings from the environment and fails early, with a fix-it
 * message, when one is missing or malformed.
 */
export function readAuthConfig(env: Readonly<Record<string, string | undefined>>): AuthConfig {
  const baseUrl = env.NEON_AUTH_BASE_URL?.trim();
  const cookieSecret = env.NEON_AUTH_COOKIE_SECRET?.trim();

  if (!baseUrl) {
    throw new Error(
      "NEON_AUTH_BASE_URL is not set. Copy the Auth URL from the Neon Console (Auth > Settings) into .env.local.",
    );
  }
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("NEON_AUTH_BASE_URL is not a valid URL.");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("NEON_AUTH_BASE_URL must start with https://");
  }

  if (!cookieSecret) {
    throw new Error(
      "NEON_AUTH_COOKIE_SECRET is not set. Generate one with `openssl rand -base64 32` and add it to .env.local.",
    );
  }
  if (cookieSecret.length < MIN_COOKIE_SECRET_LENGTH) {
    throw new Error(
      `NEON_AUTH_COOKIE_SECRET must be at least ${MIN_COOKIE_SECRET_LENGTH} characters long.`,
    );
  }

  return { baseUrl, cookieSecret };
}
