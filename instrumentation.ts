import type { Instrumentation } from "next";
import { readAppEnv } from "@/lib/app-env";
import { emailAppStarted, logAppStarted, shouldEmailAppStart } from "@/lib/app-start";
import { readAppUrl } from "@/lib/app-url";
import { logger, reportError } from "@/lib/errors";

/** Next calls this once when each server runtime starts (`next dev`, `next start` or the Docker image). */
export function register() {
  // Throws on a setting the app can't run with, which stops the server from starting.
  readAppEnv();
  readAppUrl();
  logAppStarted(logger);
  // Not awaited: a slow or missing Mailpit must not hold up the server starting.
  if (shouldEmailAppStart()) void emailAppStarted({ logger });
}

/**
 * Next calls this for every uncaught server error: Server Components, Route Handlers, Server
 * Actions and Proxy. It is the safety net for code that is not wrapped in withErrorReporting;
 * errors that were already reported are not reported twice.
 */
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  await reportError(error, {
    operation: `${context.routeType}:${context.routePath}`,
    request: { method: request.method, path: request.path },
    details: { routerKind: context.routerKind, renderSource: context.renderSource },
  });
};
