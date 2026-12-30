import Image from "next/image";
import Link from "next/link";
import { CoverArt } from "@/app/(app)/_components/cover-art";
import { EVENT_SEARCH_COPY } from "@/lib/event-search-copy";
import type { EventCardData } from "@/lib/events/cards";
import { formatEtb, formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { eventPath } from "@/lib/routes";

/**
 * One event in a grid: its cover, when, what, where, the price and how many are going. On phones the
 * cover sits beside the words, so several events fit on the screen. Times are in Addis Ababa. The whole card is the link
 * (the title's link is stretched over it), so there is one thing to press and one name to hear.
 * `note` is a short line about the person's part in it, such as "You're hosting".
 */
export function EventCard({
  event,
  locale,
  href = eventPath(event.id),
  note,
  titleAs: Title = "h2",
}: {
  event: EventCardData;
  locale: Locale;
  href?: string;
  note?: string;
  /** The heading level that fits the screen: h3 under a section's own h2. */
  titleAs?: "h2" | "h3";
}) {
  return (
    <article className="group relative grid grid-cols-[6.5rem_minmax(0,1fr)] items-start gap-4 rounded-xl has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ink sm:grid-cols-1 sm:gap-3">
      <div className="aspect-square overflow-hidden rounded-xl sm:aspect-[3/2]">
        {event.cover ? (
          // Stored files are already resized and cached for good, so the optimizer has nothing to add.
          <Image
            src={event.cover}
            alt=""
            width={960}
            height={640}
            unoptimized
            className="size-full bg-rule/40 object-cover transition-transform duration-300 motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <CoverArt kind={event.kind} className="size-full" iconClassName="size-12 sm:size-20" />
        )}
      </div>
      <div className="grid min-w-0 gap-0.5 sm:gap-1">
        <p className="text-sm font-semibold sm:text-base">
          <time dateTime={event.startsAt}>
            {formatShortDate(event.startsAt, locale)}, {formatTime(event.startsAt, locale)}
          </time>
        </p>
        <Title className="text-lg leading-snug font-semibold break-words sm:text-xl">
          <Link href={href} className="outline-none decoration-2 underline-offset-4 after:absolute after:inset-0 group-hover:underline">
            {event.title}
          </Link>
        </Title>
        <p className="text-base leading-snug break-words text-muted">
          {event.venue}, {event.area}
        </p>
        <p className="flex flex-wrap gap-x-3 text-base tabular-nums">
          <span className="font-semibold">{formatEtb(event.priceSantim, locale)}</span>
          {event.going > 0 ? <span className="text-muted">{EVENT_SEARCH_COPY[locale].going(event.going)}</span> : null}
        </p>
        {note ? <p className="text-base font-medium">{note}</p> : null}
      </div>
    </article>
  );
}
