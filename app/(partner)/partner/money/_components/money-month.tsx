import Link from "next/link";
import { ChevronDownIcon } from "@/app/(app)/_components/icons";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { ReportSections } from "@/app/(partner)/partner/_components/report-sections";
import { RemoveMoney } from "@/app/(partner)/partner/money/_components/remove-money";
import { removeMoneyAction } from "@/app/(partner)/partner/money/actions";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { actionClassName } from "@/components/ui/action-styles";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { formatDay, formatEtb, formatEthiopianMonths, formatMonthYear, formatTotal } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { MONEY_COPY } from "@/lib/money-copy";
import type { MoneyEntry } from "@/lib/money/queries";
import { MONEY_KINDS } from "@/lib/money/rules";
import { loadMoneyMonth } from "@/lib/money/service";
import { addDays, addMonths, parseMonth } from "@/lib/organizations/calendar";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { may } from "@/lib/organizations/rules";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { newMoneyPath, partnerMoneyPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

const STEP = "grid size-11 place-items-center rounded-lg hover:bg-ink/6 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

function Entry({ entry, locale }: { entry: MoneyEntry; locale: Locale }) {
  const { list, categories } = MONEY_COPY[locale];
  const what = categories[entry.category];
  const isExpense = entry.kind === "expense";
  const amount = formatEtb(entry.amountSantim, locale);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-1 py-3">
      <div className="grid gap-0.5">
        <p className="text-lg font-semibold break-words">
          {what}
          {entry.spaceName ? <span className="font-normal">, {entry.spaceName}</span> : null}
        </p>
        {entry.note ? <p className="text-base break-words">{entry.note}</p> : null}
        <p className="text-sm text-muted tabular-nums">
          {formatDay(entry.day, locale)} · {DIRECT_PAYMENT_COPY[locale].methods[entry.method]}
          {entry.recordedBy ? ` · ${list.addedBy(entry.recordedBy)}` : null}
        </p>
      </div>
      <div className="grid justify-items-end">
        <p className={`text-lg font-semibold tabular-nums ${isExpense ? "" : "text-pitch"}`}>
          <span className="sr-only">{list.kinds[entry.kind]} </span>
          {isExpense ? `−${amount}` : `+${amount}`}
        </p>
        <RemoveMoney label={list.removeOne(what, amount)} action={removeMoneyAction.bind(null, entry.id)} />
      </div>
    </li>
  );
}

/** One month of a partner's money (MED-62). Only those who see the reports get the totals (MED-64). */
export async function MoneyMonth({ searchParams }: { searchParams: PageProps<"/partner/money">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("recordMoney"), getLocale()]);
  const seesTotals = may(workspace, "seeReports");
  const copy = MONEY_COPY[locale];
  const now = new Date();
  const month = parseMonth(params.month, now);
  const thisMonth = addisAbabaDate(now).slice(0, 7);
  const { entries, totals } = await loadMoneyMonth({ organizationId: workspace.organizationId, month });
  const first = entries.length === 0 ? await loadFirstThing(workspace, "money") : null;
  const sums = [
    { label: copy.totals.bookings, santim: totals.bookingsSantim },
    { label: copy.totals.income, santim: totals.incomeSantim },
    { label: copy.totals.expenses, santim: totals.expensesSantim },
    { label: copy.totals.left, santim: totals.leftSantim },
  ];
  return (
    <div className="grid gap-8">
      {seesTotals ? <ReportSections current="money" locale={locale} /> : null}
      <section aria-labelledby="money-month" className="grid gap-6">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="flex items-center gap-1">
            <Link href={partnerMoneyPath(addMonths(month, -1))} aria-label={copy.month.previous} className={`${STEP} -ml-2.5`}>
              <ChevronDownIcon className="size-6 rotate-90" />
            </Link>
            <div className="text-center sm:min-w-48">
              <h2 id="money-month" className="text-xl font-semibold">
                {formatMonthYear(`${month}-01T09:00:00Z`, locale)}
              </h2>
              <p className="text-sm text-muted">{formatEthiopianMonths(`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1), locale)}</p>
            </div>
            {month < thisMonth ? (
              <Link href={partnerMoneyPath(addMonths(month, 1))} aria-label={copy.month.next} className={STEP}>
                <ChevronDownIcon className="size-6 -rotate-90" />
              </Link>
            ) : null}
          </div>
          {month === thisMonth ? null : (
            <Link href={partnerMoneyPath()} className={TEXT_LINK}>
              {copy.month.current}
            </Link>
          )}
          <div className="flex flex-wrap gap-3 sm:ml-auto">
            {/* The first expense has its own button below. */}
            {MONEY_KINDS.filter((kind) => !(first && kind === "expense")).map((kind) => (
              <Link key={kind} href={newMoneyPath(kind)} className={actionClassName(kind === "expense" ? "primary" : "quiet")}>
                {copy.add[kind]}
              </Link>
            ))}
          </div>
        </div>
        {seesTotals ? (
          <dl className="grid grid-cols-2 gap-x-8 gap-y-4 lg:grid-cols-4">
            {sums.map(({ label, santim }) => (
              <div key={label} className="grid content-start gap-0.5">
                <dt className="text-base text-muted">{label}</dt>
                <dd className="text-2xl font-semibold tabular-nums">{formatTotal(santim, locale)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <p className="max-w-prose text-base text-muted">{seesTotals ? copy.totals.note : copy.noTotals}</p>
      </section>
      <section aria-labelledby="money-list" className="grid gap-3">
        <h2 id="money-list" className="text-2xl font-semibold">
          {copy.list.title}
        </h2>
        {first ? (
          <FirstThingBlock first={first} locale={locale} />
        ) : entries.length === 0 ? (
          <p className="text-lg text-muted">{copy.list.empty}</p>
        ) : (
          <ul className="divide-y divide-rule border-y border-rule">
            {entries.map((entry) => (
              <Entry key={entry.id} entry={entry} locale={locale} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
