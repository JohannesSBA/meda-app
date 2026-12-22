import type { Instrumentation } from "next";
import { reportError } from "@/lib/errors";

/** Next calls this once per runtime; only Node starts the application process. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { registerNodeStartup } = await import("@/lib/app-start-node");
    registerNodeStartup();
  }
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
