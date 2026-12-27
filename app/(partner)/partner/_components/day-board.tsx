import Link from "next/link";
import type { CSSProperties } from "react";
import { formatEtb, formatHour, formatTime, formatTimeRange } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { boardHours, type DayBlock } from "@/lib/organizations/day-board";
import type { OrganizationRole } from "@/lib/organizations/rules";
import { minutesToTime } from "@/lib/organizations/space-setup-rules";
import type { loadDayBoard } from "@/lib/organizations/workspace";
import type { DayEvent } from "@/lib/organizations/workspace-queries";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { eventName, PITCH_BOOKING_COPY } from "@/lib/pitch-booking-copy";
import { bookPitchPath, partnerEventPath } from "@/lib/routes";
import { addisAbabaToUtc } from "@/lib/time";

/** A minute after midnight on `day` as a time of day, "6:00 PM". The end of the day is midnight. */
function clock(day: string, minute: number, locale: Locale): string {
  return formatTime((addisAbabaToUtc(day, minutesToTime(minute)) as Date).toISOString(), locale);
}

/** What a booked box says under its name: what is still to pay for a rented pitch, how full an event is. */
function boxDetail(event: DayEvent, locale: Locale): { text: string; isDue: boolean } {
  if (!event.isRental) return { text: PARTNER_WORKSPACE_COPY[locale].spotsBooked(event.spotsTaken, event.capacity), isDue: false };
  const copy = PITCH_BOOKING_COPY[locale].day;
  const due = event.priceSantim - event.collectedSantim;
  return due > 0 ? { text: copy.toPay(formatEtb(due, locale)), isDue: true } : { text: event.priceSantim > 0 ? copy.paid : copy.noCharge, isDue: false };
}

const BOOKED = "grid grid-cols-[5.5rem_1fr] gap-x-3 rounded-md px-3 py-2 focus-visible:outline-2 focus-visible:outline-ink";
const TINT = {
  booked: "bg-[color-mix(in_oklab,var(--pitch)_16%,var(--paper))] hover:bg-[color-mix(in_oklab,var(--pitch)_28%,var(--paper))]",
  due: "bg-[color-mix(in_oklab,var(--clay)_14%,var(--paper))] hover:bg-[color-mix(in_oklab,var(--clay)_24%,var(--paper))]",
} as const;

/** On a computer the time and what's to pay share a line, so both fit in one hour. `isShort`: under 45 minutes tall in the grid, so only its name fits there. Screen readers still get the rest. */
function Booked({ event, isShort = false, locale }: { event: DayEvent; isShort?: boolean; locale: Locale }) {
  const { text, isDue } = boxDetail(event, locale);
  const rest = isShort ? "lg:sr-only" : "lg:truncate";
  return (
    <Link href={partnerEventPath(event.id)} title={eventName(event, locale)} className={`${BOOKED} ${isDue ? TINT.due : TINT.booked} lg:h-full lg:grid-cols-[auto_minmax(0,1fr)] lg:content-start lg:gap-x-2 lg:overflow-hidden lg:px-2 lg:py-1 lg:text-sm`}>
      <span className={`row-span-2 tabular-nums lg:order-2 lg:row-span-1 ${rest}`}>{formatTimeRange(event.startsAt.toISOString(), event.durationMinutes, locale)}</span>
      <span className="line-clamp-2 min-w-0 shrink-0 font-semibold break-words lg:order-1 lg:col-span-2 lg:line-clamp-1">{eventName(event, locale)}</span>
      <span className={`col-start-2 text-sm tabular-nums lg:order-3 lg:font-medium ${rest}`}>{text}</span>
    </Link>
  );
}

type BlockProps = { block: DayBlock<DayEvent>; pitch: { id: string; name: string }; day: string; canBook: boolean; hours: { from: number }; locale: Locale };

/** One stretch of a pitch's day. On phones booked ones are rows and free hours are buttons that wrap; on a computer each sits at its time. */
function Block({ block, pitch, day, canBook, hours, locale }: BlockProps) {
  const copy = PITCH_BOOKING_COPY[locale].day;
  const place = { "--top": `calc(${block.from - hours.from * 60} * var(--minute))`, "--height": `calc(${block.to - block.from} * var(--minute) - 2px)` } as CSSProperties;
  const box = "lg:absolute lg:inset-x-0.5 lg:top-(--top) lg:h-(--height)";
  if (block.kind === "event") {
    return (
      <li style={place} className={`basis-full ${box}`}>
        <Booked event={block.event} isShort={block.to - block.from < 45} locale={locale} />
      </li>
    );
  }
  if (block.kind === "closed") {
    return (
      <li style={place} className={`basis-full rounded-md bg-ink/8 px-3 py-2 text-base lg:overflow-hidden lg:px-2 lg:py-1 lg:text-sm ${box}`}>
        <span className="font-medium break-words">{copy.closedFor(block.reason)}</span>
        <span className="block text-sm text-muted tabular-nums">
          {clock(day, block.from, locale)} – {clock(day, block.to, locale)}
        </span>
      </li>
    );
  }
  if (!canBook) return null;
  const time = clock(day, block.from, locale);
  return (
    <li style={place} className={box}>
      <Link
        href={bookPitchPath({ spaceId: pitch.id, day, time: minutesToTime(block.from), minutes: block.minutes < 60 ? block.minutes : undefined })}
        // Dozens of these are on screen at once, and few are opened.
        prefetch={false}
        aria-label={copy.bookAt(pitch.name, time)}
        className="grid min-h-11 content-center rounded-md border border-rule bg-paper px-3 text-base font-medium tabular-nums hover:border-clay hover:bg-clay/10 focus-visible:outline-2 focus-visible:outline-ink lg:h-full lg:min-h-0 lg:content-start lg:px-2 lg:py-1 lg:text-sm lg:text-muted lg:hover:text-ink"
      >
        {time}
      </Link>
    </li>
  );
}

type DayBoardProps = { board: Awaited<ReturnType<typeof loadDayBoard>>; day: string; role: OrganizationRole; canBook: boolean; locale: Locale };

/** Every pitch on one day, side by side on a computer: who has it when, what is still to pay, and the free hours to book. */
export function DayBoard({ board: { pitches, elsewhere }, day, role, canBook, locale }: DayBoardProps) {
  const copy = PITCH_BOOKING_COPY[locale].day;
  const hours = boardHours(pitches);
  const rows = Array.from({ length: hours.to - hours.from }, (_, index) => hours.from + index);
  const size = { "--day": `calc(${rows.length * 60} * var(--minute))`, "--pitches": pitches.length } as CSSProperties;
  return (
    <div className="grid gap-8">
      {pitches.length === 0 ? (
        <p className="max-w-prose text-lg text-muted">{copy.noPitches[role]}</p>
      ) : (
        <div style={size} className="[--hour:3.5rem] [--minute:calc(var(--hour)/60)] lg:grid lg:grid-cols-[3.5rem_minmax(0,1fr)]">
          <div aria-hidden="true" className="hidden pt-16 text-xs text-muted tabular-nums lg:block">
            {rows.map((hour) => (
              <span key={hour} className="block h-(--hour) pr-2 text-right">
                <span className="relative -top-2">{formatHour(hour, locale)}</span>
              </span>
            ))}
          </div>
          <ol className="grid gap-8 lg:grid-cols-[repeat(var(--pitches),minmax(11rem,1fr))] lg:gap-0 lg:overflow-x-auto">
            {pitches.map(({ space, open, blocks }) => (
              <li key={space.id} className="grid content-start gap-3 lg:gap-0">
                <div className="lg:h-16 lg:content-center lg:px-2">
                  <h3 className="truncate text-lg font-semibold">{space.name}</h3>
                  <p className="text-sm text-muted tabular-nums lg:truncate">{open ? copy.openUntil(clock(day, open.from, locale), clock(day, open.to, locale)) : copy.closed}</p>
                </div>
                <ol className="flex flex-wrap gap-2 lg:relative lg:block lg:h-(--day) lg:border-t lg:border-l lg:border-rule lg:bg-ink/4">
                  {blocks.map((block) => (
                    <Block key={`${block.kind}-${block.from}`} block={block} pitch={space} day={day} canBook={canBook && !space.retiredAt} hours={hours} locale={locale} />
                  ))}
                </ol>
                {open && !blocks.some(({ kind }) => kind === "free") ? <p className="text-base text-muted lg:sr-only">{copy.nothingFree}</p> : null}
              </li>
            ))}
          </ol>
        </div>
      )}
      {elsewhere.length > 0 ? (
        <section aria-labelledby="elsewhere-title" className="grid gap-3">
          <h3 id="elsewhere-title" className="text-lg font-semibold">
            {copy.elsewhere}
          </h3>
          <ul className="grid gap-2">
            {elsewhere.map((event) => (
              <li key={event.id}>
                <Link href={partnerEventPath(event.id)} className={`${BOOKED} ${TINT.booked}`}>
                  <span className="tabular-nums">{formatTimeRange(event.startsAt.toISOString(), event.durationMinutes, locale)}</span>
                  <span className="min-w-0 font-semibold break-words">{event.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
