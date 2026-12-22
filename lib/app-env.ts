/** Where this copy of Meda runs. It decides the defaults for email, pictures and ops notices. */
const APP_ENVS = ["local", "test", "production"] as const;

export type AppEnv = (typeof APP_ENVS)[number];

/**
 * Reads APP_ENV. Unset means `local`, so a checkout works without settings; the Docker image sets
 * `production`, so a deploy can't be mistaken for a laptop. Throws on any other value: the app
 * must not guess whether it may write to real inboxes.
 */
export function readAppEnv(env: Readonly<Record<string, string | undefined>> = process.env): AppEnv {
  const value = env.APP_ENV?.trim() || "local";
  const known = APP_ENVS.find((name) => name === value);
  if (!known) throw new Error(`APP_ENV must be ${APP_ENVS.join(", ")}; got "${value}"`);
  return known;
}
