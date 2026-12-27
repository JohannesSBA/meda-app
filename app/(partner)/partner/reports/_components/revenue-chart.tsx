import { formatAxisDay, formatCount, formatDay, formatDayRange, formatMonthYear, formatTotal } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { roundUp, type BucketSize, type RevenueBucket } from "@/lib/partner-reports/rules";
import { PARTNER_REPORTS_COPY } from "@/lib/partner-reports-copy";

/** About as many dates as fit under the bars on a phone. */
const MAX_LABELS = 5;

function bucketName({ from, to }: RevenueBucket, size: BucketSize, locale: Locale): string {
  if (size === "month") return formatMonthYear(`${from}T09:00:00Z`, locale);
  return from === to ? formatDay(from, locale) : formatDayRange(from, to, locale);
}

/** Opens inwards near the edges, so it never hangs off a phone's screen. */
function tipSide(index: number, count: number): string {
  if (index < count / 3) return "left-0";
  return index >= (count * 2) / 3 ? "right-0" : "left-1/2 -translate-x-1/2";
}

/** What was booked over time as bars. The same numbers are in the table under it, for readers who can't see or hover over the bars. */
export function RevenueChart({ size, buckets, locale }: { size: BucketSize; buckets: readonly RevenueBucket[]; locale: Locale }) {
  const copy = PARTNER_REPORTS_COPY[locale].time;
  const top = roundUp(Math.max(...buckets.map(({ santim }) => santim)) / 100) * 100;
  const every = Math.ceil(buckets.length / MAX_LABELS);
  // The last one only when there is room for it before the edge.
  const hasLabel = (index: number) => index % every === 0 && (every === 1 || buckets.length - index > every / 2);
  return (
    <div className="grid gap-3">
      <div aria-hidden="true" className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 pt-8">
        <div className="relative h-44 min-w-10 text-right text-sm text-muted tabular-nums">
          {/* Keeps the column as wide as its longest number. */}
          <span className="invisible">{formatCount(top / 100, locale)}</span>
          {[1, 0.5, 0].map((part) => (
            <span key={part} className="absolute right-0 -translate-y-1/2" style={{ top: `${(1 - part) * 100}%` }}>
              {formatCount((top / 100) * part, locale)}
            </span>
          ))}
        </div>
        <div className="relative h-44">
          {[0, 50, 100].map((top) => (
            <span key={top} className="absolute inset-x-0 border-t border-rule" style={{ top: `${top}%` }} />
          ))}
          <ol className="relative flex h-full gap-0.5">
            {buckets.map((bucket, index) => (
              <li key={bucket.from} className="group relative flex h-full min-w-0 flex-1 items-end justify-center hover:bg-ink/6">
                <span className="block w-full max-w-6 rounded-t-sm bg-chart" style={{ height: `${(bucket.santim / top) * 100}%` }} />
                <span className={`pointer-events-none absolute bottom-full z-10 mb-1 hidden rounded-md bg-ink px-2.5 py-1 text-sm whitespace-nowrap text-paper group-hover:block ${tipSide(index, buckets.length)}`}>
                  <span className="font-semibold">{formatTotal(bucket.santim, locale)}</span> {bucketName(bucket, size, locale)}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <ol className="col-start-2 flex gap-0.5 pt-2 text-sm text-muted">
          {buckets.map(({ from }, index) => (
            <li key={from} className="relative h-5 min-w-0 flex-1">
              {hasLabel(index) ? <span className={`absolute whitespace-nowrap ${buckets.length <= MAX_LABELS ? "left-1/2 -translate-x-1/2" : "left-0"}`}>{formatAxisDay(from, locale, { monthOnly: size === "month" })}</span> : null}
            </li>
          ))}
        </ol>
      </div>
      <details>
        <summary className="min-h-11 w-fit cursor-pointer content-center text-base font-semibold text-clay">{copy.table}</summary>
        <table className="w-full max-w-md text-base">
          <thead>
            <tr className="border-b border-rule text-left text-muted">
              <th scope="col" className="py-2 font-medium">
                {copy.when}
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                {copy.amount}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {buckets.map((bucket) => (
              <tr key={bucket.from}>
                <th scope="row" className="py-1.5 text-left font-normal">
                  {bucketName(bucket, size, locale)}
                </th>
                <td className="py-1.5 text-right tabular-nums">{formatTotal(bucket.santim, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
