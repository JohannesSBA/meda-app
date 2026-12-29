import Link from "next/link";
import { CoverThumb } from "@/app/(app)/_components/cover-thumb";
import { kindName } from "@/lib/events/categories";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTimeRange } from "@/lib/format";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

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
 * title links to the event's page. Dates, the price and the kind read in `locale`.
 * With `cover` (the cover picture's address, or null for none yet) the row starts with a thumbnail
 * (issue #78); leave it out where a list has no room for one.
 */
export function EventSummary({
  event,
  note,
  href,
  cover,
  locale = DEFAULT_LOCALE,
}: {
  event: EventSummaryData;
  note?: string;
  href?: string;
  cover?: string | null;
  locale?: Locale;
}) {
  const iso = event.startsAt.toISOString();
  const row = (
    <article className="grid min-w-0 gap-x-6 gap-y-1 py-4 md:grid-cols-[11rem_1fr_auto] md:items-baseline">
      <p className="text-base text-muted md:text-ink">
        <time dateTime={iso}>
          <span className="font-semibold">{formatShortDate(iso, locale)}</span>
          <span className="block md:mt-0.5">
            {formatTimeRange(iso, event.durationMinutes, locale)} {ADDIS_ABABA_ZONE_LABEL}
          </span>
        </time>
      </p>
      <div className="min-w-0">
        <h3 className="text-lg font-semibold leading-snug">
          {href ? (
            <Link
              href={href}
              className="tap-area rounded-sm underline decoration-rule decoration-2 underline-offset-4 hover:decoration-clay focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
            >
              {event.title}
            </Link>
          ) : (
            event.title
          )}
        </h3>
        <p className="text-base text-muted">
          {kindName(event.kind, locale)} · {event.venue}, {event.area}
        </p>
        {note ? <p className="mt-1 text-base font-medium">{note}</p> : null}
      </div>
      <p className="text-base font-semibold tabular-nums md:text-right">{formatEtb(event.priceSantim, locale)}</p>
    </article>
  );
  if (cover === undefined) return row;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 md:gap-x-6">
      <div className="pt-4">
        <CoverThumb url={cover} label={kindName(event.kind, locale)} />
      </div>
      {row}
    </div>
  );
}
