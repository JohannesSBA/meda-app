import Link from "next/link";
import { ActionLink } from "@/components/ui/action-link";
import type { EventListing } from "@/lib/events/rules";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortWeekday, formatTime, formatWeekday } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";
import { KindBoard } from "./kind-board";

type SiteOpeningProps = {
  next: EventListing;
  later: EventListing[];
};

const copy = LANDING_COPY.opening;

export function SiteOpening({ next, later }: SiteOpeningProps) {
  return (
    <header className="grid min-h-[min(96svh,78vw)] content-end gap-x-8 gap-y-[clamp(1rem,1.65vw,2rem)] p-[clamp(1.25rem,3.8vw,6rem)] md:grid-cols-[3fr_2fr_2fr]">
      <div className="flex flex-wrap items-start justify-between gap-6 self-start md:col-span-3">
        <div className="flex max-w-[34rem] flex-col gap-3">
          <Link href="/" rel="home" className="font-title text-3xl md:text-4xl">
            {LANDING_COPY.brand}
          </Link>
          <p className="hidden text-lg leading-snug text-muted md:block lg:text-xl">{copy.context}</p>
        </div>
        <nav aria-label="Main">
          <ul className="flex flex-col items-end gap-1.5 text-right text-base">
            {LANDING_COPY.nav.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>

      <h1 className="font-title mt-[clamp(2rem,8vh,6rem)] text-[clamp(3rem,12.7vw,13rem)] md:col-span-3 md:text-[clamp(3rem,8.4vw,12rem)]">
        <span className="sr-only">{copy.title}</span>
        {/* Shown instead: "Find a", the board of kinds, then "Book your spot." */}
        <span aria-hidden="true" className="grid gap-[0.08em]">
          <span className="flex flex-wrap items-center gap-x-[0.25em] gap-y-[0.12em]">
            <span>{copy.titleLead}</span>
            <KindBoard kinds={copy.board} />
          </span>
          <span>{copy.titleEnd}</span>
        </span>
      </h1>

      <p className="text-lg leading-snug text-muted md:hidden">{copy.context}</p>

      <div className="grid gap-5 border-t border-rule pt-5 md:col-span-3 md:grid-cols-[1fr_auto] md:items-end">
        <div className="grid gap-1">
          <p className="text-[clamp(1.35rem,2.6vw,2.75rem)] leading-tight font-medium">
            <span className="text-muted">{copy.nextLabel}</span> {formatWeekday(next.startsAt)} {formatTime(next.startsAt)}{" "}
            <span className="text-muted">{ADDIS_ABABA_ZONE_LABEL}</span>
            <span className="block">
              {next.title}, {next.area} · {formatEtb(next.priceSantim)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <ActionLink href={copy.primaryAction.href}>{copy.primaryAction.label}</ActionLink>
          <ActionLink href={copy.secondaryAction.href} variant="quiet">
            {copy.secondaryAction.label}
          </ActionLink>
        </div>
        <p className="text-sm text-muted lg:hidden">{copy.sampleNote}</p>
      </div>

      <div className="hidden gap-3 md:col-span-3 lg:flex lg:flex-wrap lg:items-baseline lg:gap-x-8">
        <p className="text-sm font-medium text-muted">{copy.laterLabel}</p>
        <ul className="flex flex-wrap gap-x-8 gap-y-2 tabular-nums">
          {later.map((event) => (
            <li key={event.id}>
              {formatShortWeekday(event.startsAt)} {formatTime(event.startsAt)} · {event.title}
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted lg:ml-auto">{copy.sampleNote}</p>
      </div>
    </header>
  );
}
