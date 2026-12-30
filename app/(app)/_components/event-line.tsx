import type { ReactNode } from "react";
import { EventThumb } from "@/app/(app)/_components/event-thumb";
import { PictureRow } from "@/app/(app)/_components/picture-row";
import { formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

/** The event fields a list row shows. */
export type EventLineData = { title: string; kind: string; venue: string; startsAt: Date };

type EventLineProps = {
  event: EventLineData;
  /** The cover picture's address, or null until it has one. */
  cover: string | null;
  href: string;
  /** What matters in this list: the price, or the person's own part in it. */
  value: ReactNode;
  locale: Locale;
};

/** One event in a guest's list: its picture, name, time and place, and one value. Times are in Addis Ababa. */
export function EventLine({ event, cover, href, value, locale }: EventLineProps) {
  const iso = event.startsAt.toISOString();
  return (
    <PictureRow
      picture={<EventThumb url={cover} kind={event.kind} />}
      title={event.title}
      detail={
        <>
          <time dateTime={iso} className="block tabular-nums">
            {formatShortDate(iso, locale)}, {formatTime(iso, locale)}
          </time>
          {event.venue}
        </>
      }
      value={value}
      href={href}
    />
  );
}
