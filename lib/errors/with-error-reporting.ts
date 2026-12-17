import type { ErrorContext, ErrorReporter } from "@/lib/errors/report-error";

/**
 * Wraps a backend function so any error it throws is reported (logged and emailed) and then
 * rethrown unchanged, so callers still see and handle the failure.
 *
 * `context` can be a function of the call's arguments, to add ids or inputs to the report.
 * Secrets in them (passwords, tokens, keys) are redacted by the reporter.
 */
export function createWithErrorReporting(report: ErrorReporter) {
  return function withErrorReporting<Args extends unknown[], Result>(
    context: ErrorContext | ((...args: Args) => ErrorContext),
    fn: (...args: Args) => Promise<Result> | Result,
  ): (...args: Args) => Promise<Result> {
    return async (...args) => {
      try {
        return await fn(...args);
      } catch (error) {
        await report(error, typeof context === "function" ? context(...args) : context);
        throw error;
      }
    };
  };
}
