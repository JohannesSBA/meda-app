import { BOOKING_HISTORY_COPY, historyLine, wasText } from "@/lib/booking-history-copy";
import type { HistoryEntry } from "@/lib/bookings/history-rules";
import { formatShortDate, formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";

/** Who in the team made, changed, took money for or cancelled a booking, oldest first (MED-62). */
export function BookingHistory({ entries, locale }: { entries: readonly HistoryEntry[]; locale: Locale }) {
  const copy = BOOKING_HISTORY_COPY[locale];
  return (
    <ol className="grid gap-3">
      {entries.map((entry, index) => {
        const at = entry.at.toISOString();
        return (
          <li key={index} className="grid text-base">
            <span className="break-words">{historyLine(entry, locale)}</span>
            {"was" in entry && entry.was ? <span className="text-sm break-words text-muted tabular-nums">{copy.before(wasText(entry.was, locale))}</span> : null}
            <time dateTime={at} className="text-sm text-muted tabular-nums">
              {formatShortDate(at, locale)}, {formatTime(at, locale)}
            </time>
          </li>
        );
      })}
    </ol>
  );
}
