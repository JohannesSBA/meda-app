import type { ReactNode } from "react";
import { LeadCard } from "@/components/ui/lead-card";
import type { Locale } from "@/lib/i18n/locales";
import { MANAGE_COPY } from "@/lib/manage-copy";

type BookedCardProps = { spots: number; capacity: number; /** Spots whose guests have checked in. */ arrived: number; locale: Locale; /** The buttons, or null once there is nothing to press. */ actions: ReactNode };

/** How full an event is: the first thing its host wants to know. */
export function BookedCard({ spots, capacity, arrived, locale, actions }: BookedCardProps) {
  const copy = MANAGE_COPY[locale];
  const { before, after } = copy.booked(capacity);
  return (
    <LeadCard labelledBy="booked-title" actionsBeside>
      <div className="grid gap-3">
        <h2 id="booked-title" className="flex flex-wrap items-baseline gap-x-2 text-lg">
          {before} <span className="font-title text-5xl tabular-nums md:text-6xl">{spots}</span> {after}
        </h2>
        <div aria-hidden className="h-2 overflow-hidden rounded-full bg-ink/10">
          <div className="h-full rounded-full bg-good" style={{ width: `${Math.min(100, (spots / Math.max(1, capacity)) * 100)}%` }} />
        </div>
        {arrived > 0 ? <p className="text-base text-muted tabular-nums">{copy.arrived(arrived)}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap gap-3 *:flex-1 *:whitespace-nowrap md:*:flex-none">{actions}</div> : null}
    </LeadCard>
  );
}
