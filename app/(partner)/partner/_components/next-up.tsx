import Link from "next/link";
import { slotState, endOf, whereUntil } from "@/app/(partner)/partner/_components/slot-words";
import { actionClassName } from "@/components/ui/action-styles";
import { LeadCard } from "@/components/ui/lead-card";
import { formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { DayEvent } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { eventName } from "@/lib/pitch-booking-copy";
import { partnerCheckInPath, partnerEventPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

function when(event: DayEvent, now: Date, locale: Locale): string {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar.nextUp;
  if (event.startsAt <= now) return copy.now(formatTime(endOf(event).toISOString(), locale));
  const start = event.startsAt.toISOString();
  const time = formatTime(start, locale);
  return addisAbabaDate(event.startsAt) === addisAbabaDate(now) ? copy.at(time) : copy.on(formatShortDate(start, locale), time);
}

/** What the team is looking for when they open the calendar: what is on now or comes next. */
export function NextUp({ event, now, locale }: { event: DayEvent; now: Date; locale: Locale }) {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar.nextUp;
  const name = eventName(event, locale);
  const { text, isDue } = slotState(event, locale);
  return (
    <LeadCard labelledBy="next-up" actionsBeside>
      <div className="grid min-w-0 gap-1">
        <p className="text-base text-muted">{when(event, now, locale)}</p>
        <h2 id="next-up" className="font-title text-3xl break-words">
          {name}
        </h2>
        <p className="text-lg">{whereUntil(event, locale)}</p>
        <p className={`text-lg font-semibold tabular-nums ${isDue ? "text-clay" : ""}`}>{text}</p>
      </div>
      <div className="flex gap-3 *:flex-1 md:*:flex-none">
        {event.isRental ? null : (
          <Link href={partnerCheckInPath(event.id)} className={actionClassName("quiet")}>
            {copy.checkIn}
          </Link>
        )}
        <Link href={partnerEventPath(event.id)} aria-label={`${copy.open}: ${name}`} className={actionClassName("quiet")}>
          {copy.open}
        </Link>
      </div>
    </LeadCard>
  );
}
