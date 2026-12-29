import type { EventVisibility } from "@/lib/events/visibility";
import { isOwnEvent } from "@/lib/events/rules";

/**
 * Guests reporting an event (issue #85). Pure rules: no database, no Next, so client
 * components can use the reasons and limits too.
 */

/** Why someone reports an event. Each maps to words in lib/report-copy.ts. */
export const REPORT_REASONS = ["fake", "host-no-show", "wrong-details", "unsafe", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** The longest note a report can carry. */
export const REPORT_NOTE_MAX = 500;

export type ReportPolicy = {
  /** Reports from this many different guests who booked pause sales and hold the payout. */
  pauseThreshold: number;
  /** The most reports one person can send in a day, across all events. */
  perDay: number;
};

type Env = Record<string, string | undefined>;

function positiveWhole(raw: string | undefined, fallback: number, name: string): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) throw new Error(`${name} must be a whole number of at least 1, got "${raw}"`);
  return value;
}

/** Reads MEDA_REPORT_PAUSE_THRESHOLD (default 3) and MEDA_REPORTS_PER_DAY (default 5). */
export function readReportPolicy(env: Env = process.env): ReportPolicy {
  return {
    pauseThreshold: positiveWhole(env.MEDA_REPORT_PAUSE_THRESHOLD, 3, "MEDA_REPORT_PAUSE_THRESHOLD"),
    perDay: positiveWhole(env.MEDA_REPORTS_PER_DAY, 5, "MEDA_REPORTS_PER_DAY"),
  };
}

export type ReportInput = { reason: ReportReason; note: string | null };

/** The reason and note from a form, or null when the reason isn't one Meda knows. A long note is cut. */
export function parseReportInput(reason: unknown, note: unknown): ReportInput | null {
  if (typeof reason !== "string" || !(REPORT_REASONS as readonly string[]).includes(reason)) return null;
  const text = typeof note === "string" ? note.trim().slice(0, REPORT_NOTE_MAX) : "";
  return { reason: reason as ReportReason, note: text || null };
}

export type ReportRefusal = "not-found" | "host" | "cancelled" | "already-reported" | "too-many";

/** Whether `userId` may report the event now. */
export function decideReport({
  event,
  userId,
  organizationId = null,
  reporterBooked,
  alreadyReported,
  reportsToday,
  policy,
}: {
  event: { organizerId: string | null; organizationId: string | null; visibility: EventVisibility; cancelledAt: Date | null; hostBanned?: boolean } | null;
  userId: string;
  /** The partner the person belongs to, if any (MED-18). */
  organizationId?: string | null;
  /** Whether they have a confirmed booking: outsiders aren't told a private event exists (MED-19). */
  reporterBooked: boolean;
  alreadyReported: boolean;
  reportsToday: number;
  policy: ReportPolicy;
}): { ok: true } | { ok: false; reason: ReportRefusal } {
  if (!userId) throw new Error("decideReport needs the reporter's id");
  if (!event) return { ok: false, reason: "not-found" };
  if (isOwnEvent(event, { userId, organizationId })) return { ok: false, reason: "host" };
  if (event.visibility === "private" && !reporterBooked) return { ok: false, reason: "not-found" };
  if (event.cancelledAt !== null) return { ok: false, reason: "cancelled" };
  if (alreadyReported) return { ok: false, reason: "already-reported" };
  if (reportsToday >= policy.perDay) return { ok: false, reason: "too-many" };
  return { ok: true };
}

/** True when enough guests who booked have reported the event to pause it. */
export function shouldPauseSales(bookedReporters: number, policy: ReportPolicy): boolean {
  return bookedReporters >= policy.pauseThreshold;
}
