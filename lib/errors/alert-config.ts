/**
 * Where error alerts go and how often. Configuration is data (AGENTS.md §3.2), so every value
 * comes from the environment, with defaults that work out of the box.
 */
export const DEFAULT_ALERT_EMAIL_TO = "johannesseleshi@gmail.com";

/** Resend's shared test sender. Set ERROR_ALERT_EMAIL_FROM to a verified domain in production. */
export const DEFAULT_ALERT_EMAIL_FROM = "Meda alerts <onboarding@resend.dev>";

export const DEFAULT_THROTTLE_MINUTES = 15;

export type AlertConfig = {
  /** Recipients of alert emails. */
  to: string[];
  from: string;
  /** Resend API key. Without one, errors are still logged but no email is sent. */
  resendApiKey: string | undefined;
  /** The same error (same operation, type and message) is emailed at most once per window. */
  throttleMs: number;
  /** Shown in the subject so a production alert is not mistaken for a local one. */
  environment: string;
};

type Env = Record<string, string | undefined>;

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** Reads and validates the alert settings; throws on a malformed value instead of guessing. */
export function readAlertConfig(env: Env = process.env): AlertConfig {
  const to = (env.ERROR_ALERT_EMAIL_TO?.trim() || DEFAULT_ALERT_EMAIL_TO)
    .split(",")
    .map((address) => address.trim())
    .filter(Boolean);
  for (const address of to) {
    if (!EMAIL_PATTERN.test(address)) {
      throw new Error(`ERROR_ALERT_EMAIL_TO has an invalid address: "${address}"`);
    }
  }

  const minutesText = env.ERROR_ALERT_THROTTLE_MINUTES?.trim();
  const minutes = minutesText ? Number(minutesText) : DEFAULT_THROTTLE_MINUTES;
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new Error(
      `ERROR_ALERT_THROTTLE_MINUTES must be a number of minutes, 0 or more; got "${minutesText}"`,
    );
  }

  return {
    to,
    from: env.ERROR_ALERT_EMAIL_FROM?.trim() || DEFAULT_ALERT_EMAIL_FROM,
    resendApiKey: env.RESEND_API_KEY?.trim() || undefined,
    throttleMs: minutes * 60_000,
    environment: env.VERCEL_ENV || env.NODE_ENV || "development",
  };
}
