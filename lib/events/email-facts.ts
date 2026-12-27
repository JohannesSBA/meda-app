import type { EmailFact } from "@/lib/email/layout";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime } from "@/lib/format";

/** What an email says about an event. */
export type EventSummary = { title: string; startsAt: Date; venue: string; area: string };

/** One event, or several dates of a recurring one. They share a title and a place. */
export type EventDates = readonly [EventSummary, ...EventSummary[]];

function when({ startsAt }: EventSummary): string {
  const iso = startsAt.toISOString();
  return `${formatShortDate(iso)}, ${formatTime(iso)} ${ADDIS_ABABA_ZONE_LABEL}`;
}

/** When and where, in Addis Ababa time, for the list of facts in an email. */
export function eventFacts(events: EventDates): EmailFact[] {
  const [{ venue, area }] = events;
  return [
    { label: "When", value: events.map(when) },
    { label: "Where", value: `${venue}, ${area}` },
  ];
}
