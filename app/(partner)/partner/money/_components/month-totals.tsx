import { formatTotal } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { MONEY_COPY } from "@/lib/money-copy";
import type { MoneyTotals } from "@/lib/money/rules";

/** What came in beside what was spent, as two bars to the same scale, and where it came from. */
export function MonthTotals({ totals, locale }: { totals: MoneyTotals; locale: Locale }) {
  const copy = MONEY_COPY[locale].totals;
  const cameIn = totals.bookingsSantim + totals.incomeSantim;
  const most = Math.max(cameIn, totals.expensesSantim);
  const bars = [
    { label: copy.cameIn, santim: cameIn, color: "bg-chart" },
    { label: copy.spent, santim: totals.expensesSantim, color: "bg-ink/35" },
  ];
  return (
    <div className="grid max-w-2xl gap-4">
      <dl className="grid gap-4">
        {bars.map(({ label, santim, color }) => (
          <div key={label} className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1.5 text-lg">
            <dt>{label}</dt>
            <dd className="font-semibold tabular-nums">{formatTotal(santim, locale)}</dd>
            {/* Only what draws the number again, so it says nothing to a screen reader. */}
            <dd aria-hidden="true" className="col-span-2 h-3 rounded-full bg-ink/6">
              <span className={`block h-full rounded-full ${color}`} style={{ width: most > 0 ? `${(santim / most) * 100}%` : 0 }} />
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-base text-muted">
        {totals.incomeSantim > 0 ? `${copy.from(formatTotal(totals.bookingsSantim, locale), formatTotal(totals.incomeSantim, locale))} ` : null}
        {copy.note}
      </p>
    </div>
  );
}
