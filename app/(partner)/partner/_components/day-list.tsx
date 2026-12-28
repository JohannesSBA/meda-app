import { slotState, whereUntil } from "@/app/(partner)/partner/_components/slot-words";
import { ListRow } from "@/components/ui/list-row";
import { formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { DayEvent } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { eventName } from "@/lib/pitch-booking-copy";
import { partnerEventPath } from "@/lib/routes";

type DayListProps = {
  events: readonly DayEvent[];
  /** What the card above already shows, or null. */
  nextId: string | null;
  /** The time now on today's list, which splits it in two. Null on any other day. */
  now: Date | null;
  locale: Locale;
};

/** A day as a list by time, for phones and tablets. On a computer the board beside it says the same. */
export function DayList({ events, nextId, now, locale }: DayListProps) {
  const copy = PARTNER_WORKSPACE_COPY[locale].calendar;
  const rest = events.filter(({ id }) => id !== nextId);
  const parts = now
    ? [
        { title: copy.later, events: rest.filter(({ startsAt }) => startsAt > now) },
        { title: copy.earlier, events: rest.filter(({ startsAt }) => startsAt <= now) },
      ]
    : [{ title: null, events: rest }];
  return (
    <div className="grid gap-6 empty:hidden lg:hidden">
      {parts
        .filter((part) => part.events.length > 0)
        .map((part) => (
          <section key={part.title} aria-label={part.title ?? copy.day.name}>
            {part.title ? <h2 className="text-lg font-semibold">{part.title}</h2> : null}
            <ul>
              {part.events.map((event) => {
                const { text, isDue } = slotState(event, locale);
                const value = event.isRental ? text : PARTNER_WORKSPACE_COPY[locale].spotsTaken(event.spotsTaken, event.capacity);
                return (
                  <ListRow
                    key={event.id}
                    lead={formatTime(event.startsAt.toISOString(), locale)}
                    title={eventName(event, locale)}
                    detail={whereUntil(event, locale)}
                    value={<span className={isDue ? "text-clay" : undefined}>{value}</span>}
                    href={partnerEventPath(event.id)}
                  />
                );
              })}
            </ul>
          </section>
        ))}
    </div>
  );
}
