import "server-only";
import { readAlertConfig, type AlertConfig } from "@/lib/errors/alert-config";
import { logger } from "@/lib/errors/logger";
import { createErrorReporter, type ErrorReporter } from "@/lib/errors/report-error";
import { createWithErrorReporting } from "@/lib/errors/with-error-reporting";
import { createEmailSender, readEmailProvider, type EmailProvider } from "@/lib/email/email-provider";

export type { ErrorContext, Incident } from "@/lib/errors/report-error";
export { logger } from "@/lib/errors/logger";

let defaultReporter: ErrorReporter | undefined;

/** Built on first use so env vars are read at runtime, not at build time. */
function getDefaultReporter(): ErrorReporter {
  if (defaultReporter) return defaultReporter;

  let config: AlertConfig;
  try {
    config = readAlertConfig();
  } catch (configError) {
    // Bad alert settings must not hide the original error: log loudly and keep logging errors.
    logger.error("error_alert.config_invalid", { error: configError });
    config = readAlertConfig({ NODE_ENV: process.env.NODE_ENV });
    defaultReporter = createErrorReporter({ config, logger });
    return defaultReporter;
  }

  let provider: EmailProvider;
  try {
    provider = readEmailProvider();
  } catch (providerError) {
    logger.error("error_alert.email_config_invalid", { error: providerError });
    provider = { kind: "disabled", reason: "email settings are invalid" };
  }

  if (provider.kind === "disabled") {
    logger.warn("error_alert.email_disabled", {
      reason: `${provider.reason}; errors are logged but not emailed`,
    });
  }
  defaultReporter = createErrorReporter({
    config,
    logger,
    sendEmail: createEmailSender(provider, { from: config.from }),
  });
  return defaultReporter;
}

/**
 * Report a backend error: it is logged as JSON with an incident id and emailed to
 * ERROR_ALERT_EMAIL_TO. Never throws. Use it where you catch an error and recover from it.
 */
export const reportError: ErrorReporter = (error, context) => getDefaultReporter()(error, context);

/**
 * Wrap a Server Action, route handler or `lib/` function so anything it throws is reported
 * and rethrown:
 *
 *   export const loginAction = withErrorReporting({ operation: "auth.login" }, async (form) => { ... });
 */
export const withErrorReporting = createWithErrorReporting(reportError);
