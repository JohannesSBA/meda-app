import { toCsv } from "@/lib/csv";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { kindName } from "@/lib/events/categories";
import { santimToEtb } from "@/lib/events/new-event";
import type { Locale } from "@/lib/i18n/locales";
import type { ListedEvent } from "@/lib/organizations/workspace-queries";
import { PARTNER_EVENTS_COPY } from "@/lib/partner-events-copy";
import { eventStatusText } from "@/lib/partner-workspace-copy";
import { addisAbabaDate, addisAbabaTime } from "@/lib/time";

type Column = keyof (typeof PARTNER_EVENTS_COPY)["en"]["columns"];

/** The partner's events as a spreadsheet (MED-57). `showsMoney` adds what each one took, which only the owner sees. */
export function eventsCsv(events: readonly ListedEvent[], { showsMoney, locale }: { showsMoney: boolean; locale: Locale }): string {
  const copy = PARTNER_EVENTS_COPY[locale];
  const cells: Record<Column, (event: ListedEvent) => string | number> = {
    title: (event) => event.title,
    kind: (event) => kindName(event.kind, locale),
    date: (event) => addisAbabaDate(event.startsAt),
    start: (event) => addisAbabaTime(event.startsAt),
    minutes: (event) => event.durationMinutes,
    venue: (event) => event.venue,
    space: (event) => event.spaceName ?? "",
    area: (event) => event.area,
    status: (event) => eventStatusText(event, locale) ?? copy.state.options.on,
    visibility: (event) => EVENT_FORM_COPY[locale].visibility.options[event.visibility].label,
    price: (event) => Number(santimToEtb(event.priceSantim)),
    capacity: (event) => event.capacity,
    booked: (event) => event.spotsTaken,
    arrived: (event) => event.arrived,
    collected: (event) => Number(santimToEtb(event.collectedSantim)),
    note: (event) => event.note ?? "",
  };
  const columns = (Object.keys(cells) as Column[]).filter((column) => showsMoney || column !== "collected");
  return toCsv([columns.map((column) => copy.columns[column]), ...events.map((event) => columns.map((column) => cells[column](event)))]);
}
