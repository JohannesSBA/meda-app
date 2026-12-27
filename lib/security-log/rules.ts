import type { LimitName, PublicLimitName } from "@/lib/limits/rules";

/** What Meda records so an attack, or a limit that is too low, can be seen (MED-47). Never an email or network address. */
export const SECURITY_EVENTS = [
  /** A limit refused a try. */
  "refused",
  /** Meda emailed its owner about many refusals. Kept so it happens once an hour for each limit. */
  "alerted",
  "new-device",
  "password",
  "bank-added",
  "bank-replaced",
  "second-step-on",
  "second-step-off",
  "second-step-reset",
  "staff-added",
  "staff-removed",
  "staff-role",
] as const;
export type SecurityEventKind = (typeof SECURITY_EVENTS)[number];

/** What happens to one account, rather than to a limit. */
export type AccountEventKind = Exclude<SecurityEventKind, "refused" | "alerted">;

export type AnyLimit = LimitName | PublicLimitName;

/** Said on the privacy page. */
export const SECURITY_LOG_DAYS = 90;
/** What the admin screen counts. */
export const SECURITY_REPORT_DAYS = 7;

/** Refusals by one limit within an hour that are worth an email. */
const ALERT_AFTER = 50;
/** Fewer for the ones real people almost never reach. */
const ALERT_SOONER: Partial<Record<AnyLimit, number>> = { secondStep: 10, setUpSecondStep: 10, changeBankAccount: 10, confirmPassword: 20 };

export function alertAfter(limit: AnyLimit): number {
  return ALERT_SOONER[limit] ?? ALERT_AFTER;
}

const HOUR = 60 * 60_000;

/** The start of the hour `at` is in. */
export function hourOf(at: Date): Date {
  return new Date(Math.floor(at.getTime() / HOUR) * HOUR);
}
