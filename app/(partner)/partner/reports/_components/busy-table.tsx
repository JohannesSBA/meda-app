import { formatHour, formatHours, weekdayName } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import type { BusyHours } from "@/lib/partner-reports/rules";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";

/** From barely used to the busiest: how much of the chart green a cell takes. Written out so Tailwind finds them. */
const STEPS = ["bg-chart/10", "bg-chart/20", "bg-chart/35", "bg-chart/50", "bg-chart text-paper"] as const;

/** Hours played by weekday and time of day. A real table with the numbers in it; the color only makes the busy part easy to find. */
export function BusyTable({ busy, locale }: { busy: BusyHours; locale: Locale }) {
  const copy = PARTNER_REPORTS_COPY[locale].busy;
  const most = Math.max(...busy.minutes.flat());
  const shade = (minutes: number) => (minutes > 0 ? STEPS[Math.ceil((minutes / most) * STEPS.length) - 1] : "");
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-center text-sm tabular-nums">
      <caption className="pb-2 text-left text-base text-muted">{copy.caption}</caption>
      <thead>
        <tr className="text-muted">
          <th scope="col" className="w-14 text-left font-medium">
            <span className="sr-only">{copy.hour}</span>
          </th>
          {busy.minutes.map((_, index) => (
            <th key={index} scope="col" className="truncate py-1 font-medium">
              {weekdayName(index + 1, locale, "short")}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {busy.hours.map((hour, row) => (
          <tr key={hour}>
            <th scope="row" className="pr-1 text-left font-medium whitespace-nowrap text-muted">
              {formatHour(hour, locale)}
            </th>
            {busy.minutes.map((day, index) => (
              <td key={index} className={`h-8 rounded-sm font-medium ${shade(day[row])}`}>
                {day[row] > 0 ? formatHours(day[row], locale) : null}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
