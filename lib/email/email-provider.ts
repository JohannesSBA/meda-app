import "server-only";
import { readAppEnv, type AppEnv } from "@/lib/app-env";
import { createMailpitSender, createResendSender, type EmailSender } from "@/lib/email/send-email";

/**
 * Which service sends the app's email. Local work goes to Mailpit so no real inbox is ever
 * written to by accident, tests send nothing, and production goes to Resend. EMAIL_PROVIDER
 * overrides the choice.
 */
export type EmailProvider =
  | { kind: "mailpit"; url: string }
  | { kind: "resend"; apiKey: string }
  | { kind: "disabled"; reason: string };

export const DEFAULT_MAILPIT_URL = "http://localhost:8025";

type Env = Record<string, string | undefined>;

const DEFAULT_PROVIDERS = { local: "mailpit", test: "none", production: "resend" } as const satisfies Record<AppEnv, string>;

/** Reads and validates the email settings; throws on a malformed value instead of guessing. */
export function readEmailProvider(env: Env = process.env): EmailProvider {
  const choice = env.EMAIL_PROVIDER?.trim().toLowerCase() || DEFAULT_PROVIDERS[readAppEnv(env)];

  if (choice === "mailpit") {
    const url = env.MAILPIT_URL?.trim() || DEFAULT_MAILPIT_URL;
    if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) {
      throw new Error(`MAILPIT_URL must be an http(s) URL; got "${url}"`);
    }
    return { kind: "mailpit", url };
  }
  if (choice === "resend") {
    const apiKey = env.RESEND_API_KEY?.trim();
    return apiKey
      ? { kind: "resend", apiKey }
      : { kind: "disabled", reason: "RESEND_API_KEY is not set" };
  }
  if (choice === "none") return { kind: "disabled", reason: "email is turned off" };
  throw new Error(`EMAIL_PROVIDER must be mailpit, resend or none; got "${env.EMAIL_PROVIDER}"`);
}

/** Builds the sender for a provider, or undefined when email is turned off. */
export function createEmailSender(
  provider: EmailProvider,
  { from, fetchImpl }: { from: string; fetchImpl?: typeof fetch },
): EmailSender | undefined {
  switch (provider.kind) {
    case "mailpit":
      return createMailpitSender({ baseUrl: provider.url, from, fetchImpl });
    case "resend":
      return createResendSender({ apiKey: provider.apiKey, from, fetchImpl });
    case "disabled":
      return undefined;
  }
}
