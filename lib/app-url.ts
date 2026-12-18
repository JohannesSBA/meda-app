type Env = Record<string, string | undefined>;

export const DEFAULT_APP_URL = "http://localhost:3000";

/**
 * The app's public origin, for links that leave the app: emails, and Chapa's return and callback
 * URLs. APP_URL wins; on Vercel without it, the production domain Vercel provides; locally,
 * http://localhost:3000. Throws on a malformed APP_URL instead of sending broken links.
 */
export function readAppUrl(env: Env = process.env): string {
  const configured = env.APP_URL?.trim();
  if (configured) {
    if (!URL.canParse(configured) || !/^https?:$/.test(new URL(configured).protocol)) {
      throw new Error(`APP_URL must be an http(s) URL; got "${configured}"`);
    }
    return new URL(configured).origin;
  }
  const vercel = env.VERCEL_PROJECT_PRODUCTION_URL?.trim();
  if (vercel) return `https://${vercel}`;
  return DEFAULT_APP_URL;
}

/** `path` on the app's public origin. */
export function appUrl(path: string, env: Env = process.env): string {
  return new URL(path, readAppUrl(env)).toString();
}
