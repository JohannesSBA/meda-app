import { redact } from "@/lib/errors/redact";

export type LogLevel = "info" | "warn" | "error";

export type LogEntry = {
  level: LogLevel;
  /** A stable, searchable name for what happened, e.g. "auth.login_failed". */
  event: string;
  time: string;
  [field: string]: unknown;
};

export type LogWriter = (entry: LogEntry) => void;

/**
 * Writes one JSON object per line, which hosting log viewers (Vercel, Docker, etc.) can search
 * and filter by field. Fields are redacted before they are written.
 */
export const consoleLogWriter: LogWriter = (entry) => {
  const line = JSON.stringify(entry);
  if (entry.level === "error") console.error(line);
  else if (entry.level === "warn") console.warn(line);
  else console.info(line);
};

export type Logger = {
  info: (event: string, fields?: Record<string, unknown>) => void;
  warn: (event: string, fields?: Record<string, unknown>) => void;
  error: (event: string, fields?: Record<string, unknown>) => void;
};

export function createLogger(
  write: LogWriter = consoleLogWriter,
  now: () => Date = () => new Date(),
): Logger {
  const log = (level: LogLevel) => (event: string, fields: Record<string, unknown> = {}) => {
    const safeFields = redact(fields) as Record<string, unknown>;
    write({ ...safeFields, level, event, time: now().toISOString() });
  };
  return { info: log("info"), warn: log("warn"), error: log("error") };
}

export const logger = createLogger();
