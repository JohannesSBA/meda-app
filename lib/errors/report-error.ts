import "server-only";
import type { AlertConfig } from "@/lib/errors/alert-config";
import { hideQueryValues } from "@/lib/errors/hide-query-values";
import type { Logger } from "@/lib/errors/logger";
import { redact, redactUrl } from "@/lib/errors/redact";
import type { EmailSender } from "@/lib/email/send-email";

/** What was happening when the error occurred. Everything here is redacted before it leaves. */
export type ErrorContext = {
  /** A stable name for the backend operation, e.g. "auth.login" or "tickets.checkout". */
  operation: string;
  /** The signed-in user, if any, so an incident can be traced back to who hit it. */
  userId?: string;
  /** The request that failed, when there is one. */
  request?: { method?: string; path?: string };
  /** Anything else that helps debugging: ids, inputs, flags. Secrets are redacted. */
  details?: Record<string, unknown>;
};

/** What happened to the alert email for one incident. */
export type AlertOutcome = "sent" | "throttled" | "disabled" | "failed" | "already-reported";

export type Incident = {
  /** Short id to quote to support or search in the logs. */
  id: string;
  fingerprint: string;
  email: AlertOutcome;
};

export type ErrorReporter = (error: unknown, context: ErrorContext) => Promise<Incident>;

type ReporterDeps = {
  config: AlertConfig;
  logger: Logger;
  /** Missing when no email provider is configured: incidents are then only logged. */
  sendEmail?: EmailSender;
  now?: () => Date;
  newId?: () => string;
};

/** Keeps the throttle map from growing without bound on a long-lived server. */
const MAX_TRACKED_FINGERPRINTS = 500;

/**
 * Builds the function the rest of the backend calls when something fails. It logs the error
 * as structured JSON, then emails the configured address. Reporting never throws: a broken
 * alert path must not turn one failure into two, so email failures are logged instead.
 */
export function createErrorReporter({
  config,
  logger,
  sendEmail,
  now = () => new Date(),
  newId = () => crypto.randomUUID().slice(0, 8),
}: ReporterDeps): ErrorReporter {
  const lastEmailedAt = new Map<string, number>();
  const reported = new WeakMap<object, Incident>();

  const report: ErrorReporter = async (error, rawContext) => {
    const context: ErrorContext = rawContext.request?.path
      ? { ...rawContext, request: { ...rawContext.request, path: redactUrl(rawContext.request.path) } }
      : rawContext;

    if (typeof error === "object" && error !== null) {
      const earlier = reported.get(error);
      // The same error object often passes through a wrapper and then Next's onRequestError.
      if (earlier) return { ...earlier, email: "already-reported" };
    }

    const occurredAt = now();
    const summary = summarize(error);
    const fingerprint = `${context.operation}|${summary.name}|${summary.message}`;
    const incident: Incident = { id: newId(), fingerprint, email: "disabled" };
    if (typeof error === "object" && error !== null) reported.set(error, incident);

    logger.error("backend.error", {
      incidentId: incident.id,
      operation: context.operation,
      userId: context.userId,
      request: context.request,
      details: context.details,
      error: summary,
    });

    if (!sendEmail) {
      return incident;
    }

    const previous = lastEmailedAt.get(fingerprint);
    if (previous !== undefined && occurredAt.getTime() - previous < config.throttleMs) {
      incident.email = "throttled";
      return incident;
    }
    rememberEmail(lastEmailedAt, fingerprint, occurredAt.getTime());

    try {
      await sendEmail({
        to: config.to,
        ...buildAlertEmail({ incident, context, summary, occurredAt, config }),
      });
      incident.email = "sent";
    } catch (emailError) {
      // Let the next occurrence try again instead of staying silent for the whole window.
      lastEmailedAt.delete(fingerprint);
      incident.email = "failed";
      logger.error("error_alert.email_failed", {
        incidentId: incident.id,
        error: summarize(emailError),
      });
    }
    return incident;
  };

  return async (error, context) => {
    try {
      hideQueryValues(error);
      return await report(error, context);
    } catch (reportingError) {
      // Last resort: something in the reporting path itself broke (e.g. a value the logger
      // can't serialize). Keep the promise never to throw, and still leave a trace.
      console.error(
        JSON.stringify({
          level: "error",
          event: "error_alert.report_failed",
          operation: context.operation,
          error: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
          reportingError: String(reportingError),
        }),
      );
      return { id: "unreported", fingerprint: context.operation, email: "failed" };
    }
  };
}

type ErrorSummary = { name: string; message: string; stack?: string; digest?: string; cause?: unknown };

/** Turns any thrown value (not only Error) into something we can log and email. */
export function summarize(error: unknown): ErrorSummary {
  if (error instanceof Error) {
    const digest = "digest" in error && typeof error.digest === "string" ? error.digest : undefined;
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
      ...(digest ? { digest } : {}),
      ...(error.cause !== undefined ? { cause: redact(error.cause) } : {}),
    };
  }
  return { name: "NonErrorThrown", message: typeof error === "string" ? error : JSON.stringify(redact(error)) };
}

function rememberEmail(map: Map<string, number>, fingerprint: string, at: number) {
  map.delete(fingerprint);
  map.set(fingerprint, at);
  if (map.size > MAX_TRACKED_FINGERPRINTS) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
  }
}

const SUBJECT_MESSAGE_LIMIT = 120;

function buildAlertEmail({
  incident,
  context,
  summary,
  occurredAt,
  config,
}: {
  incident: Incident;
  context: ErrorContext;
  summary: ErrorSummary;
  occurredAt: Date;
  config: AlertConfig;
}) {
  const message =
    summary.message.length > SUBJECT_MESSAGE_LIMIT
      ? `${summary.message.slice(0, SUBJECT_MESSAGE_LIMIT - 1)}…`
      : summary.message;
  const subject = `[Meda ${config.environment}] ${context.operation} failed: ${message}`;

  const lines = [
    `Incident: ${incident.id}`,
    `Time (UTC): ${occurredAt.toISOString()}`,
    `Environment: ${config.environment}`,
    `Operation: ${context.operation}`,
    `User: ${context.userId ?? "not signed in / unknown"}`,
    context.request ? `Request: ${context.request.method ?? ""} ${context.request.path ?? ""}`.trim() : null,
    "",
    `Error: ${summary.name}: ${summary.message}`,
    summary.digest ? `Digest: ${summary.digest}` : null,
    "",
    "Details:",
    JSON.stringify(redact(context.details ?? {}), null, 2),
    summary.cause !== undefined ? `\nCause:\n${JSON.stringify(summary.cause, null, 2)}` : null,
    "",
    "Stack:",
    summary.stack ?? "(no stack)",
    "",
    `Search the server logs for incidentId "${incident.id}". The same error is emailed at most once every ${Math.round(config.throttleMs / 60_000)} min.`,
  ];
  return { subject, text: lines.filter((line) => line !== null).join("\n") };
}
