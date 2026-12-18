import Link from "next/link";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTimeRange } from "@/lib/format";

/** The event fields a list row shows. */
export type EventSummaryData = {
  title: string;
  kind: string;
  venue: string;
  area: string;
  startsAt: Date;
  durationMinutes: number;
  priceSantim: number;
};

/**
 * One event in a signed-in list: what, when (in Addis Ababa time), where and the price.
 * `note` is a short line about the person's part in it, such as "Hosting". With `href`, the
 * title links to the event's page.
 */
export function EventSummary({ event, note, href }: { event: EventSummaryData; note?: string; href?: string }) {
  const iso = event.startsAt.toISOString();
  return (
    <article className="grid gap-x-6 gap-y-1 py-4 md:grid-cols-[11rem_1fr_auto] md:items-baseline">
      <p className="text-base text-muted md:text-ink">
        <time dateTime={iso}>
          <span className="font-semibold">{formatShortDate(iso)}</span>
          <span className="block md:mt-0.5">
            {formatTimeRange(iso, event.durationMinutes)} {ADDIS_ABABA_ZONE_LABEL}
          </span>
        </time>
      </p>
      <div className="min-w-0">
        <h3 className="text-lg font-semibold leading-snug">
          {href ? (
            <Link
              href={href}
              className="rounded-sm underline decoration-rule decoration-2 underline-offset-4 hover:decoration-clay focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {event.title}
            </Link>
          ) : (
            event.title
          )}
        </h3>
        <p className="text-base text-muted">
          {event.kind} · {event.venue}, {event.area}
        </p>
        {note ? <p className="mt-1 text-base font-medium">{note}</p> : null}
      </div>
      <p className="text-base font-semibold tabular-nums md:text-right">{formatEtb(event.priceSantim)}</p>
    </article>
  );
}
