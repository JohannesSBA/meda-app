import { formatTime } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { DOOR_COPY } from "@/lib/offline-copy";
import { CHECK_IN_COPY } from "@/lib/ticket-copy";
import type { CheckInProblemRow } from "@/lib/tickets/queries";

/** Everyone let in without internet whose ticket turned out not to be good: used twice, cancelled, or not for this event (MED-91). */
export function CheckInProblems({ problems, locale }: { problems: CheckInProblemRow[]; locale: Locale }) {
  if (problems.length === 0) return null;
  const copy = DOOR_COPY[locale];
  const why = ({ reason, checkedInAt }: CheckInProblemRow) => {
    if (reason !== "already-in") return CHECK_IN_COPY[locale].refusals[reason];
    return checkedInAt ? copy.usedBefore(formatTime(checkedInAt.toISOString(), locale)) : null;
  };
  return (
    <section aria-labelledby="problems-title" className="grid gap-3">
      <div className="grid gap-1">
        <h2 id="problems-title" className="text-xl font-semibold">
          {copy.problemsTitle}
        </h2>
        <p className="text-base text-muted">{copy.problemsIntro}</p>
      </div>
      <ul className="grid divide-y divide-rule border-y border-rule">
        {problems.map((problem) => (
          <li key={problem.id} className="grid py-3 sm:grid-cols-[1fr_auto] sm:gap-x-4">
            <span className="text-lg font-medium">{problem.name ?? copy.unknownTicket}</span>
            <span className="text-base text-muted tabular-nums sm:text-right">{copy.letInAt(formatTime(problem.arrivedAt.toISOString(), locale))}</span>
            <span className="text-base sm:col-span-2">{why(problem)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
