import { formatEtb, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { DayEvent, WorkspaceEvent } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";

/** What the calendar says about something on it. */

/** The number that matters: what is still to pay for a rented pitch, how full an event is. */
export function slotState(event: DayEvent, locale: Locale): { text: string; isDue: boolean } {
  if (!event.isRental) return { text: PARTNER_WORKSPACE_COPY[locale].spotsBooked(event.spotsTaken, event.capacity), isDue: false };
  const copy = PITCH_BOOKING_COPY[locale].day;
  const due = event.priceSantim - event.collectedSantim;
  return due > 0 ? { text: copy.toPay(formatEtb(due, locale)), isDue: true } : { text: event.priceSantim > 0 ? copy.paid : copy.noCharge, isDue: false };
}

export function endOf(event: Pick<WorkspaceEvent, "startsAt" | "durationMinutes">): Date {
  return new Date(event.startsAt.getTime() + event.durationMinutes * 60_000);
}

/** "Near pitch, until 7:30 PM". */
export function whereUntil(event: WorkspaceEvent, locale: Locale): string {
  const until = PARTNER_WORKSPACE_COPY[locale].calendar.nextUp.until(formatTime(endOf(event).toISOString(), locale));
  return [event.spaceName ?? event.venue, until].join(", ");
}
