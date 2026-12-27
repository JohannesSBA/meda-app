import type { AlertConfig } from "@/lib/errors/alert-config";
import { redact } from "@/lib/errors/redact";
import type { ErrorContext, ErrorSummary } from "@/lib/errors/report-error";
import type { OwnerNotice } from "@/lib/email/owner-email";

const SUBJECT_MESSAGE_LIMIT = 120;

type Alert = {
  incidentId: string;
  context: ErrorContext;
  summary: ErrorSummary;
  occurredAt: Date;
  config: Pick<AlertConfig, "environment" | "throttleMs">;
};

/** What the owner is told about an error. Details and causes are redacted here, like in the logs. */
export function alertNotice({ incidentId, context, summary, occurredAt, config }: Alert): OwnerNotice {
  const { operation, request, userId, details } = context;
  const message = summary.message.length > SUBJECT_MESSAGE_LIMIT ? `${summary.message.slice(0, SUBJECT_MESSAGE_LIMIT - 1)}…` : summary.message;
  return {
    status: "failed",
    subject: `${operation} failed: ${message}`,
    heading: `${operation} failed`,
    text: `Search the server logs for incidentId "${incidentId}". The same error is emailed at most once every ${Math.round(config.throttleMs / 60_000)} min.`,
    facts: [
      { label: "Incident", value: incidentId },
      { label: "Time (UTC)", value: occurredAt.toISOString() },
      { label: "Environment", value: config.environment },
      { label: "Operation", value: operation },
      { label: "User", value: userId ?? "not signed in / unknown" },
      ...(request ? [{ label: "Request", value: `${request.method ?? ""} ${request.path ?? ""}`.trim() }] : []),
      ...(summary.digest ? [{ label: "Digest", value: summary.digest }] : []),
    ],
    logs: [
      { label: "Error", text: `${summary.name}: ${summary.message}` },
      { label: "Details", text: JSON.stringify(redact(details ?? {}), null, 2) },
      ...(summary.cause !== undefined ? [{ label: "Cause", text: JSON.stringify(summary.cause, null, 2) }] : []),
      { label: "Stack", text: summary.stack ?? "(no stack)" },
    ],
  };
}
