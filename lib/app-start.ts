import "server-only";
import { readEmailProvider } from "@/lib/email/email-provider";
import type { Logger } from "@/lib/errors/logger";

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

/**
 * Logs one `app.started` line when a server runtime starts, so the logs show each start and
 * the settings it started with (environment, runtime, where email goes).
 */
export function logAppStarted(logger: Logger, env: Env = process.env): void {
  logger.info("app.started", {
    environment: env.VERCEL_ENV || env.NODE_ENV || "development",
    runtime: env.NEXT_RUNTIME || "nodejs",
    email: describeEmail(env),
    ...(env.VERCEL_GIT_COMMIT_SHA ? { commit: env.VERCEL_GIT_COMMIT_SHA.slice(0, 7) } : {}),
  });
}
