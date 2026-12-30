import { CoverArt } from "@/app/(app)/_components/cover-art";
import { isSoldOut, type EventListing } from "@/lib/events/rules";
import { formatEtb, formatShortWeekday, formatTime } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";

const copy = LANDING_COPY.schedule;

/** An example event, laid out like the real ones on the event list (`EventCard`). It isn't a link: there is nothing behind it. */
export function SampleCard({ event }: { event: EventListing }) {
  return (
    <article className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-4 sm:grid-cols-1 sm:gap-3">
      <CoverArt kind={event.kind} className="aspect-square rounded-xl sm:aspect-[3/2]" iconClassName="size-12 sm:size-20" />
      <div className="grid min-w-0 gap-0.5 sm:gap-1">
        <p className="text-sm font-semibold sm:text-base">
          {formatShortWeekday(event.startsAt)}, {formatTime(event.startsAt)}
        </p>
        <h3 className="text-lg leading-snug font-semibold break-words sm:text-xl">{event.title}</h3>
        <p className="text-base leading-snug break-words text-muted">
          {event.venue}, {event.area}
        </p>
        <p className="flex flex-wrap gap-x-3 text-base tabular-nums">
          <span className="font-semibold">{formatEtb(event.priceSantim)}</span>
          <span className="text-muted">{isSoldOut(event) ? copy.soldOut : copy.going(event.capacity - event.spotsLeft)}</span>
        </p>
      </div>
    </article>
  );
}
