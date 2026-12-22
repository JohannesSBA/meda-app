import { readAppEnv } from "@/lib/app-env";

type Env = Record<string, string | undefined>;

const DEFAULT_APP_URL = "http://localhost:3000";

/**
 * The app's public origin, for links that leave the app: emails, and Chapa's return and callback
 * URLs. Without APP_URL it is http://localhost:3000, except in production, which has no default.
 * Throws on a missing or malformed address instead of sending broken links.
 */
export function readAppUrl(env: Env = process.env): string {
  const configured = env.APP_URL?.trim();
  if (configured) {
    if (!URL.canParse(configured) || !/^https?:$/.test(new URL(configured).protocol)) {
      throw new Error(`APP_URL must be an http(s) URL; got "${configured}"`);
    }
    return new URL(configured).origin;
  }
  if (readAppEnv(env) === "production") throw new Error("APP_URL must be set to the public address in production");
  return DEFAULT_APP_URL;
}

/** `path` on the app's public origin. */
export function appUrl(path: string, env: Env = process.env): string {
  return new URL(path, readAppUrl(env)).toString();
}
