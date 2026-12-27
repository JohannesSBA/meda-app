import "server-only";
import { readAppEnv } from "@/lib/app-env";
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
  const commit = env.APP_COMMIT?.trim().slice(0, 7);
  return {
    environment: readAppEnv(env),
    runtime: env.NEXT_RUNTIME || "nodejs",
    email: describeEmail(env),
    ...(commit ? { commit } : {}),
  };
}

/**
 * Logs one `app.started` line when a server runtime starts, so the logs show each start and
 * the settings it started with (environment, runtime, where email goes).
 */
export function logAppStarted(logger: Logger, env: Env = process.env): void {
  logger.info("app.started", describeStart(env));
}

/** Whether a start is worth an email: once per server, and never from tests. */
export function shouldEmailAppStart(env: Env = process.env): boolean {
  return readAppEnv(env) !== "test" && (env.NEXT_RUNTIME || "nodejs") === "nodejs";
}

/**
 * Emails the owner that the app started, with the same details as the log line. In production this
 * is the sign that a release is live: it names the commit that is running.
 */
export function emailAppStarted(
  { env = process.env, logger, now = () => new Date(), fetchImpl }: {
    env?: Env;
    logger: Logger;
    now?: () => Date;
    fetchImpl?: typeof fetch;
  },
): Promise<NotifyResult> {
  const details = describeStart(env);
  return notifyOwner(
    {
      subject: `App started${details.commit ? ` (${details.commit})` : ""}`,
      status: "info",
      text: `Meda started at ${now().toISOString()}.`,
      facts: [
        { label: "Environment", value: details.environment },
        { label: "Runtime", value: details.runtime },
        { label: "Email", value: details.email },
        ...(details.commit ? [{ label: "Commit", value: details.commit }] : []),
      ],
    },
    { env, logger, fetchImpl },
  );
}
