import "server-only";
import { readEmailProvider } from "@/lib/email/email-provider";
import type { Logger } from "@/lib/errors/logger";
import { notifyOwner, type NotifyResult } from "@/lib/notify-owner";

type Env = Record<string, string | undefined>;

/** Where email goes, said without secrets: never the Resend key. */
function describeEmail(env: Env): string {
  try {
    const provider = readEmailProvider(env);
    if (provider.kind === "mailpit") return `mailpit (${provider.url})`;
    if (provider.kind === "resend") return "resend";
    return `off (${provider.reason})`;
  } catch (error) {
    return `invalid settings (${error instanceof Error ? error.message : String(error)})`;
  }
}

function describeStart(env: Env) {
  return {
    environment: env.VERCEL_ENV || env.NODE_ENV || "development",
    runtime: env.NEXT_RUNTIME || "nodejs",
    email: describeEmail(env),
    ...(env.VERCEL_GIT_COMMIT_SHA ? { commit: env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) } : {}),
  };
}

/**
 * Logs one `app.started` line when a server runtime starts, so the logs show each start and
 * the settings it started with (environment, runtime, where email goes).
 */
export function logAppStarted(logger: Logger, env: Env = process.env): void {
  logger.info("app.started", describeStart(env));
}

/**
 * Whether a start is worth an email. On Vercel every cold start of a function starts the app
 * again, so there the build email stands for the deploy instead. CI has no inbox to send to.
 */
export function shouldEmailAppStart(env: Env = process.env): boolean {
  return !env.VERCEL && !env.GITHUB_ACTIONS && (env.NEXT_RUNTIME || "nodejs") === "nodejs";
}

/** Emails the owner that the app started, with the same details as the log line. */
export function emailAppStarted(
  { env = process.env, logger, now = () => new Date(), fetchImpl }: {
    env?: Env;
    logger: Logger;
    now?: () => Date;
    fetchImpl?: typeof fetch;
  },
): Promise<NotifyResult> {
  const details = describeStart(env);
  const mode = env.NODE_ENV === "production" ? "next start" : "next dev";
  return notifyOwner(
    {
      subject: `App started (${mode})`,
      text: [
        `Meda started at ${now().toISOString()}.`,
        "",
        `Command: ${mode}`,
        `Environment: ${details.environment}`,
        `Runtime: ${details.runtime}`,
        `Email: ${details.email}`,
        ...(details.commit ? [`Commit: ${details.commit}`] : []),
      ].join("\n"),
    },
    { env, logger, fetchImpl },
  );
}
