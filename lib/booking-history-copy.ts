import type { BookingWas, HistoryEntry } from "@/lib/bookings/history-rules";
import { formatEtb, formatShortDate, formatTimeRange } from "@/lib/format";
import { defineCopies } from "@/lib/i18n/copy";
import type { Locale } from "@/lib/i18n/locales";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

/** Words for who made, changed or cancelled a booking (MED-62). */
const en = {
  title: "History",
  historyOf: (name: string) => `History of ${name}'s booking`,
  someone: "someone who deleted their account",
  actions: {
    booked: (who: string) => `Booked by ${who}`,
    changed: (who: string) => `Changed by ${who}`,
    cancelled: (who: string) => `Cancelled by ${who}`,
    paid: (who: string, amount: string) => `${amount} recorded as paid by ${who}`,
    undone: (who: string, amount: string) => `Payment of ${amount} undone by ${who}`,
  },
  before: (what: string) => `Before: ${what}`,
};

/** The Amharic is a draft for a native speaker to check. */
export const BOOKING_HISTORY_COPY = defineCopies(en, {
  title: "ታሪክ",
  historyOf: (name) => `የ${name} ቦታ ታሪክ`,
  someone: "መለያውን የሰረዘ ሰው",
  actions: {
    booked: (who) => `ያስያዘው፦ ${who}`,
    changed: (who) => `የቀየረው፦ ${who}`,
    cancelled: (who) => `የሰረዘው፦ ${who}`,
    paid: (who, amount) => `የ${amount} ክፍያ የመዘገበው፦ ${who}`,
    undone: (who, amount) => `የ${amount} ክፍያ የቀለበሰው፦ ${who}`,
  },
  before: (what) => `ከዚህ በፊት፦ ${what}`,
});

/** "Changed by Samuel Kebede". */
export function historyLine(entry: HistoryEntry, locale: Locale): string {
  const { actions, someone } = BOOKING_HISTORY_COPY[locale];
  const who = entry.by ?? someone;
  return "amountSantim" in entry ? actions[entry.action](who, formatEtb(entry.amountSantim, locale)) : actions[entry.action](who);
}

/** What a change replaced: "Thu, Dec 24, 2:00 – 4:00 PM, Near pitch, 3,000 ETB". */
export function wasText({ startsAt, durationMinutes, spaceName, priceSantim, spots }: BookingWas, locale: Locale): string {
  return [
    startsAt && durationMinutes ? `${formatShortDate(startsAt, locale)}, ${formatTimeRange(startsAt, durationMinutes, locale)}` : null,
    spaceName,
    priceSantim === undefined ? null : formatEtb(priceSantim, locale),
    spots === undefined ? null : PARTNER_WORKSPACE_COPY[locale].spots(spots),
  ]
    .filter(Boolean)
    .join(", ");
}
