import Link from "next/link";
import { ChoiceMenu } from "@/app/(partner)/partner/_components/choice-menu";
import { DayGroups } from "@/app/(partner)/partner/_components/day-groups";
import { FirstThingBlock } from "@/app/(partner)/partner/_components/first-thing-block";
import { ReportSections } from "@/app/(partner)/partner/_components/report-sections";
import { MonthTotals } from "@/app/(partner)/partner/money/_components/month-totals";
import { RemoveMoney } from "@/app/(partner)/partner/money/_components/remove-money";
import { removeMoneyAction } from "@/app/(partner)/partner/money/actions";
import { ActionDock } from "@/components/ui/action-dock";
import { actionClassName } from "@/components/ui/action-styles";
import { ListRow } from "@/components/ui/list-row";
import { DIRECT_PAYMENT_COPY } from "@/lib/direct-payment-copy";
import { formatEtb, formatEthiopianMonths, formatMonthYear, formatShortMonth, formatTotal } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { MONEY_COPY } from "@/lib/money-copy";
import type { MoneyEntry } from "@/lib/money/queries";
import { MONEY_KINDS } from "@/lib/money/rules";
import { loadMoneyMonth } from "@/lib/money/service";
import { addDays, addMonths, monthChoices, parseMonth } from "@/lib/organizations/calendar";
import { loadFirstThing } from "@/lib/organizations/first-thing-service";
import { may } from "@/lib/organizations/rules";
import { requireWorkspace } from "@/lib/organizations/workspace";
import { newMoneyPath, partnerMoneyPath } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

function Entry({ entry, locale }: { entry: MoneyEntry; locale: Locale }) {
  const { list, categories } = MONEY_COPY[locale];
  const what = categories[entry.category];
  const amount = formatEtb(entry.amountSantim, locale);
  return (
    <ListRow
      title={entry.spaceName ? `${what}, ${entry.spaceName}` : what}
      detail={[entry.note, DIRECT_PAYMENT_COPY[locale].methods[entry.method]].filter(Boolean).join(" · ")}
      value={
        <>
          <span className="sr-only">{list.kinds[entry.kind]} </span>
          {entry.kind === "expense" ? `−${amount}` : <span className="text-good">+{amount}</span>}
        </>
      }
      opens={
        <>
          {entry.recordedBy ? <p className="text-base text-muted">{list.addedBy(entry.recordedBy)}</p> : null}
          <RemoveMoney label={list.removeOne(what, amount)} action={removeMoneyAction.bind(null, entry.id)} />
        </>
      }
    />
  );
}

/** One month of a partner's money (MED-62), opening with what is left over. Only those who see the reports get the totals (MED-64). */
export async function MoneyMonth({ searchParams }: { searchParams: PageProps<"/partner/money">["searchParams"] }) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace("recordMoney"), getLocale()]);
  const seesTotals = may(workspace, "seeReports");
  const copy = MONEY_COPY[locale];
  const now = new Date();
  const month = parseMonth(params.month, now);
  const thisMonth = addisAbabaDate(now).slice(0, 7);
  const { entries, totals } = await loadMoneyMonth({ organizationId: workspace.organizationId, month });
  const first = entries.length === 0 ? await loadFirstThing(workspace, "money") : null;
  const nameOf = (shown: string) => formatMonthYear(`${shown}-01T09:00:00Z`, locale);
  const months = monthChoices(month, thisMonth).map((choice) => ({ href: partnerMoneyPath(choice === thisMonth ? undefined : choice), text: nameOf(choice), isCurrent: choice === month }));
  return (
    <div className="grid gap-6 md:gap-8">
      {seesTotals ? <ReportSections current="money" locale={locale} /> : null}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-1 items-start justify-between gap-3">
          <div className="grid min-w-0 gap-1.5">
            <h1 className="grid gap-1">
              {seesTotals ? (
                <>
                  <span className="text-base text-muted">{copy.totals.left(nameOf(month))} </span>
                  <span className="font-title text-4xl break-words md:text-5xl">{formatTotal(totals.leftSantim, locale)}</span>
                </>
              ) : (
                <span className="font-title text-4xl break-words md:text-5xl">
                  <span className="sr-only">{copy.title}: </span>
                  {nameOf(month)}
                </span>
              )}
            </h1>
            <p className="text-base text-muted">{formatEthiopianMonths(`${month}-01`, addDays(`${addMonths(month, 1)}-01`, -1), locale)}</p>
          </div>
          <ChoiceMenu label={copy.month} current={formatShortMonth(`${month}-01`, locale)} groups={[{ label: copy.month, links: months }]} />
        </div>
        <ActionDock>
          {/* The first expense has its own button below. */}
          {MONEY_KINDS.filter((kind) => !(first && kind === "expense")).map((kind) => (
            <Link key={kind} href={newMoneyPath(kind)} className={actionClassName(kind === "expense" ? "primary" : "quiet")}>
              {copy.add[kind]}
            </Link>
          ))}
        </ActionDock>
      </div>
      {seesTotals ? <MonthTotals totals={totals} locale={locale} /> : <p className="max-w-prose text-base text-muted">{copy.noTotals}</p>}
      <section aria-labelledby="money-list" className="grid gap-3">
        <h2 id="money-list" className="sr-only">
          {copy.list.title}
        </h2>
        {first ? (
          <FirstThingBlock first={first} locale={locale} />
        ) : entries.length === 0 ? (
          <p className="border-t border-rule pt-6 text-lg text-muted">{copy.list.empty}</p>
        ) : (
          <DayGroups items={entries} dayOf={({ day }) => day} row={(entry) => <Entry entry={entry} locale={locale} />} heading="h3" now={now} locale={locale} />
        )}
      </section>
    </div>
  );
}
