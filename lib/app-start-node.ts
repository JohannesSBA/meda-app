import "server-only";
import { readAppEnv } from "@/lib/app-env";
import { emailAppStarted, logAppStarted, shouldEmailAppStart } from "@/lib/app-start";
import { readAppUrl } from "@/lib/app-url";
import { logger } from "@/lib/errors";

/** Imported only by the Node runtime branch in instrumentation.ts. */
export function registerNodeStartup(): void {
  try {
    readAppEnv();
    readAppUrl();
  } catch (error) {
    // Throwing leaves Next answering 500; terminate an unusable Node process instead.
    logger.error("app.settings_invalid", { error });
    process.exit(1);
  }
  logAppStarted(logger);
  // A slow or missing email service must not hold up the server starting.
  if (shouldEmailAppStart()) void emailAppStarted({ logger });
}
