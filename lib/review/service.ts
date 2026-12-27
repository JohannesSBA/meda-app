import "server-only";
import { recordAdminAction } from "@/lib/admin/queries";
import { lockEventForBooking } from "@/lib/bookings/queries";
import { getDb } from "@/lib/db/client";
import { logger, withErrorReporting } from "@/lib/errors";
import { notify } from "@/lib/notifications/queries";
import { notifyOwner } from "@/lib/notify-owner";
import { clearReview, listEventsInReview, type EventInReview } from "@/lib/review/queries";
import { isUuid } from "@/lib/uuid";

/** How many held events /admin/reviews shows at once. */
export const EVENTS_IN_REVIEW_LIMIT = 50;

/** Events red flags sent to an admin (issue #86), for /admin/reviews. Callers check the admin first. */
export const loadEventsInReview = withErrorReporting(
  () => ({ operation: "review.list" }),
  async (): Promise<EventInReview[]> => listEventsInReview(getDb(), { limit: EVENTS_IN_REVIEW_LIMIT }),
);

export type ClearReviewResult = { ok: true } | { ok: false; reason: "no-event" | "not-held" };

/**
 * An admin checked a held event and found it fine (issue #86): it goes live, the host is told, the
 * action is logged and the owner emailed. To reject it, the admin removes the event from /admin
 * instead, which refunds everyone. Callers check the admin first.
 */
export const clearEventReview = withErrorReporting(
  ({ adminId, eventId }: { adminId: string; eventId: string; now: Date }) => ({ operation: "review.clear", userId: adminId, details: { eventId } }),
  async ({ adminId, eventId, now }: { adminId: string; eventId: string; now: Date }): Promise<ClearReviewResult> => {
    if (!adminId) throw new Error("clearEventReview needs the admin's id");
    if (!isUuid(eventId)) return { ok: false, reason: "no-event" };
    const result = await getDb().transaction(async (tx) => {
      const event = await lockEventForBooking(tx, eventId);
      if (!event) return { ok: false, reason: "no-event" } as const;
      if (!(await clearReview(tx, eventId))) return { ok: false, reason: "not-held" } as const;
      await recordAdminAction(tx, { adminId, action: "clear_review", targetKind: "event", targetId: eventId, targetLabel: event.title, now });
      if (event.organizerId) await notify(tx, { userId: event.organizerId, kind: "event_review_cleared", eventId });
      return { ok: true, title: event.title } as const;
    });
    if (!result.ok) return result;
    await notifyOwner({ status: "info", subject: `Event live after review: ${result.title}`, text: `Admin ${adminId} checked ${result.title} (${eventId}) and let it go live.` }, { logger });
    return { ok: true };
  },
);
