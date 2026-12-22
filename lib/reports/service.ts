import "server-only";
import { recordAdminAction } from "@/lib/admin/queries";
import { lockEventForBooking } from "@/lib/bookings/queries";
import { getDb } from "@/lib/db/client";
import { logger, withErrorReporting } from "@/lib/errors";
import { loadEventActor } from "@/lib/events/access";
import { notify } from "@/lib/notifications/queries";
import { notifyOwner } from "@/lib/notify-owner";
import { rememberPerson } from "@/lib/people/queries";
import {
  dismissReports as dismissOpenReports,
  hasConfirmedBooking,
  hasReported,
  holdPayoutForReports,
  insertReport,
  listReportedEvents,
  lockReporter,
  openBookedReports,
  pauseSales,
  reportsSince,
  type ReportedEvent,
} from "@/lib/reports/queries";
import { decideReport, parseReportInput, readReportPolicy, shouldPauseSales, type ReportPolicy, type ReportRefusal } from "@/lib/reports/rules";
import { isUuid } from "@/lib/uuid";

const DAY_MS = 24 * 60 * 60 * 1000;

/** How many reported events the admin list shows at once. */
export const REPORTED_EVENTS_LIMIT = 50;

export type ReportResult = { ok: true; paused: boolean } | { ok: false; reason: ReportRefusal | "invalid" };

/**
 * Records `userId`'s report on the event (issue #85). Under the event lock, so two reports at once
 * both count and only one of them pauses sales. When guests who booked reach the threshold, sales
 * pause, the host is told (not who reported) and the owner gets an email.
 */
export const reportEvent = withErrorReporting(
  ({ userId, eventId }: { userId: string; name: string; eventId: string; reason: unknown; note: unknown; now: Date; policy?: ReportPolicy }) => ({
    operation: "reports.report_event",
    userId,
    details: { eventId },
  }),
  async ({
    userId,
    name,
    eventId,
    reason,
    note,
    now,
    policy = readReportPolicy(),
  }: {
    userId: string;
    /** Their name, remembered so admins see who reported even when this is their first action on Meda. */
    name: string;
    eventId: string;
    reason: unknown;
    note: unknown;
    now: Date;
    policy?: ReportPolicy;
  }): Promise<ReportResult> => {
    if (!userId) throw new Error("reportEvent needs the reporter's id");
    const input = parseReportInput(reason, note);
    if (!input) return { ok: false, reason: "invalid" };
    if (!isUuid(eventId)) return { ok: false, reason: "not-found" };

    const outcome = await getDb().transaction(async (tx) => {
      // The reporter first, so their daily count can't be read twice at once; then the event, as everywhere.
      await lockReporter(tx, userId);
      const event = await lockEventForBooking(tx, eventId);
      const reporterBooked = await hasConfirmedBooking(tx, { eventId, userId });
      const decision = decideReport({
        event,
        reporterBooked,
        ...(await loadEventActor(tx, userId)),
        alreadyReported: event ? await hasReported(tx, { eventId, userId }) : false,
        reportsToday: await reportsSince(tx, { userId, since: new Date(now.getTime() - DAY_MS) }),
        policy,
      });
      if (!decision.ok || !event) return decision.ok ? ({ ok: false, reason: "not-found" } as const) : decision;
      await insertReport(tx, { eventId, userId, input, reporterBooked, now });
      await rememberPerson(tx, { userId, name, now });
      const paused = shouldPauseSales(await openBookedReports(tx, eventId), policy) && (await pauseSales(tx, { eventId, now }));
      if (paused) await holdPayoutForReports(tx, { eventId, now });
      if (paused && event.organizerId) await notify(tx, { userId: event.organizerId, kind: "sales_paused", eventId });
      return { ok: true, paused, title: event.title } as const;
    });
    if (!outcome.ok) return outcome;
    if (outcome.paused) {
      await notifyOwner(
        {
          subject: `Sales paused: guests reported ${outcome.title}`,
          text: `${policy.pauseThreshold} or more guests who booked reported the event ${outcome.title} (${eventId}). Sales are paused and its payout is held. Look at it on /admin/reports.`,
        },
        { logger },
      );
    }
    return { ok: true, paused: outcome.paused };
  },
);

/** Whether `userId` already reported the event, so the page says so instead of offering the form again. */
export const loadHasReported = withErrorReporting(
  ({ eventId, userId }: { eventId: string; userId: string }) => ({ operation: "reports.has_reported", userId, details: { eventId } }),
  async ({ eventId, userId }: { eventId: string; userId: string }): Promise<boolean> => hasReported(getDb(), { eventId, userId }),
);

/** Events with open reports, for /admin/reports. Callers check the admin first. */
export const loadReportedEvents = withErrorReporting(
  () => ({ operation: "reports.list" }),
  async (): Promise<ReportedEvent[]> => listReportedEvents(getDb(), { limit: REPORTED_EVENTS_LIMIT }),
);

export type DismissResult = { ok: true } | { ok: false; reason: "no-event" | "no-reports" };

/**
 * An admin found nothing wrong (issue #85): the open reports are dismissed, sales reopen, the host
 * is told if sales had been paused, and the action is logged. Callers check the admin first.
 */
export const dismissEventReports = withErrorReporting(
  ({ adminId, eventId }: { adminId: string; eventId: string; now: Date }) => ({ operation: "reports.dismiss", userId: adminId, details: { eventId } }),
  async ({ adminId, eventId, now }: { adminId: string; eventId: string; now: Date }): Promise<DismissResult> => {
    if (!adminId) throw new Error("dismissEventReports needs the admin's id");
    if (!isUuid(eventId)) return { ok: false, reason: "no-event" };
    const result = await getDb().transaction(async (tx) => {
      const event = await lockEventForBooking(tx, eventId);
      if (!event) return { ok: false, reason: "no-event" } as const;
      const { dismissed, wasPaused } = await dismissOpenReports(tx, { eventId, adminId, now });
      if (dismissed === 0 && !wasPaused) return { ok: false, reason: "no-reports" } as const;
      await recordAdminAction(tx, { adminId, action: "dismiss_reports", targetKind: "event", targetId: eventId, targetLabel: event.title, now });
      if (wasPaused && event.organizerId) await notify(tx, { userId: event.organizerId, kind: "sales_resumed", eventId });
      return { ok: true, title: event.title, dismissed } as const;
    });
    if (!result.ok) return result;
    await notifyOwner(
      { subject: `Reports dismissed on ${result.title}`, text: `Admin ${adminId} dismissed ${result.dismissed} reports on ${result.title} (${eventId}). Sales are open again.` },
      { logger },
    );
    return { ok: true };
  },
);
