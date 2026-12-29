import { Fragment, type ReactNode } from "react";
import { formatNamedDay } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { addisAbabaDate } from "@/lib/time";

type DayGroupsProps<Item> = {
  /** Already in order, so everything on one day is together. */
  items: readonly Item[];
  /** The item's day in Addis Ababa, such as "2026-12-25". */
  dayOf: (item: Item) => string;
  /** The item as a `ListRow`. */
  row: (item: Item) => ReactNode;
  /** The headings' level, one below the title above the list. */
  heading?: "h2" | "h3";
  now: Date;
  locale: Locale;
};

/** A list under a heading for each day, so no row has to repeat its date. */
export function DayGroups<Item extends { id: string }>({ items, dayOf, row, heading: Heading = "h2", now, locale }: DayGroupsProps<Item>) {
  const thisYear = addisAbabaDate(now).slice(0, 4);
  return (
    <div className="grid gap-6">
      {[...Map.groupBy(items, dayOf)].map(([day, ofDay]) => (
        <div key={day}>
          <Heading className="text-lg font-semibold">
            <time dateTime={day}>
              {formatNamedDay(day, locale)}
              {day.startsWith(thisYear) ? null : <span className="font-normal text-muted">, {day.slice(0, 4)}</span>}
            </time>
          </Heading>
          <ul>
            {ofDay.map((item) => (
              <Fragment key={item.id}>{row(item)}</Fragment>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
