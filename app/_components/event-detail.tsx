import type { EventListing } from "@/lib/events/rules";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatTimeRange, formatWeekday } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";

type EventDetailProps = {
  event: EventListing;
};

const copy = LANDING_COPY.detail;

/** One listing opened up: the day, the directions and the booking terms. */
export function EventDetail({ event }: EventDetailProps) {
  const rows: Array<[string, string]> = [
    [copy.rows.type, event.kind],
    [copy.rows.when, `${formatWeekday(event.startsAt)}, ${formatTimeRange(event.startsAt, event.durationMinutes)} ${ADDIS_ABABA_ZONE_LABEL}`],
    [copy.rows.where, `${event.venue}, ${event.area}`],
    [copy.rows.price, `${formatEtb(event.priceSantim)} ${copy.perSpot}`],
    [copy.rows.spots, copy.spotsOf(event.spotsLeft, event.capacity)],
    [copy.rows.arrive, copy.arrive],
    [copy.rows.bring, copy.bring],
  ];

  return (
    <section
      id="event"
      aria-labelledby="event-heading"
      className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] gap-8 px-[clamp(1.25rem,4vw,6rem)] md:grid-cols-6"
    >
      <article className="grid gap-6 rounded-2xl bg-pitch p-[clamp(1.25rem,3vw,3rem)] text-chalk md:col-span-4 md:col-start-2">
        <h2 id="event-heading" className="font-title text-[clamp(2.25rem,5vw,5.5rem)]">
          {event.title}
        </h2>
        <dl className="grid gap-x-8 md:grid-cols-2">
          {rows.map(([term, value]) => (
            <div key={term} className="grid gap-1 border-t border-chalk/25 py-3">
              <dt className="text-sm text-chalk/75">{term}</dt>
              <dd className="text-lg leading-snug">{value}</dd>
            </div>
          ))}
        </dl>
      </article>
      <p className="max-w-[45ch] text-lg leading-snug md:col-span-3">{copy.caption}</p>
    </section>
  );
}
