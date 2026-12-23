import Image from "next/image";
import Link from "next/link";
import type { EventCardData } from "@/lib/events/cards";
import { categoryOf, kindName, type EventCategoryId } from "@/lib/events/categories";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { eventPath } from "@/lib/routes";

const GREEN = "bg-pitch text-chalk";
const CLAY = "bg-clay text-on-clay";
const INK = "bg-ink text-paper";

/** Until an event has a cover, its card is a block of one of Meda's colors, by category, so a full grid still reads as different things. */
const COVERLESS: Record<EventCategoryId, string> = {
  football: GREEN,
  running: CLAY,
  wellness: INK,
  sports: GREEN,
  social: CLAY,
  culture: INK,
  learning: GREEN,
  other: CLAY,
};

/**
 * One event in a grid: its cover, when, what, where and the price. The whole card is the link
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
  const kind = kindName(event.kind, locale);
  return (
    <article className="group relative grid content-start gap-3 rounded-lg has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-4 has-[a:focus-visible]:outline-ink">
      <div className="aspect-[3/2] overflow-hidden rounded-lg">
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
          <span
            aria-hidden="true"
            data-testid="cover-fallback"
            className={`${COVERLESS[categoryOf(event.kind).id]} flex size-full items-end p-5 font-title text-4xl break-words sm:text-3xl lg:text-4xl`}
          >
            {kind}
          </span>
        )}
      </div>
      <div className="grid min-w-0 gap-1">
        <p className="text-base font-semibold text-clay">
          <time dateTime={event.startsAt}>
            {formatShortDate(event.startsAt, locale)}, {formatTime(event.startsAt, locale)} {ADDIS_ABABA_ZONE_LABEL}
          </time>
        </p>
        <Title className="text-xl font-semibold leading-snug break-words">
          <Link href={href} className="outline-none decoration-2 underline-offset-4 after:absolute after:inset-0 group-hover:underline">
            {event.title}
          </Link>
        </Title>
        <p className="text-base break-words text-muted">
          {kind} · {event.venue}, {event.area}
        </p>
        <p className="text-base font-semibold tabular-nums">{formatEtb(event.priceSantim, locale)}</p>
        {note ? <p className="text-base font-medium">{note}</p> : null}
      </div>
    </article>
  );
}
