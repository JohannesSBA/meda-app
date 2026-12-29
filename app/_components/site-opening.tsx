import Link from "next/link";
import { ActionLink } from "@/components/ui/action-link";
import { Brand } from "@/components/ui/brand";
import type { EventListing } from "@/lib/events/rules";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortWeekday, formatTime, formatWeekday } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";
import { KindBoard } from "./kind-board";

type SiteOpeningProps = {
  next: EventListing;
  later: EventListing[];
};

const copy = LANDING_COPY.opening;

const NAV_LINK =
  "rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";
const PAGE_X = "px-[clamp(1.25rem,4vw,6rem)]";

function SectionLinks({ className }: { className: string }) {
  return (
    <ul className={className}>
      {LANDING_COPY.nav.map((link) => (
        <li key={link.href}>
          <a href={link.href} className={NAV_LINK}>
            {link.label}
          </a>
        </li>
      ))}
    </ul>
  );
}

/**
 * The top of the home page: a slim bar (brand, section links, sign in), then the heading, what
 * Meda is, the two actions and the next event. Sized to fit one screen without filling it, so the
 * schedule starts within reach on large displays too.
 */
export function SiteOpening({ next, later }: SiteOpeningProps) {
  return (
    <header className="mx-auto grid w-full max-w-[110rem]">
      <div className={`relative flex items-center justify-between gap-6 py-5 ${PAGE_X}`}>
        <Link href="/" rel="home" className="tap-area font-title text-3xl">
          <Brand />
        </Link>
        <nav aria-label="Main" className="flex items-center gap-6 text-base">
          <SectionLinks className="hidden items-center gap-6 lg:flex" />
          {/* Phones and tablets fold the section links behind one button; no script needed. */}
          <details className="group lg:hidden">
            <summary className={`min-h-11 cursor-pointer list-none content-center [&::-webkit-details-marker]:hidden ${NAV_LINK}`}>
              {LANDING_COPY.menu}
            </summary>
            {/* Anchored to the whole bar, not the button, so it stays on screen on the narrowest phones. */}
            <SectionLinks className="absolute inset-x-[clamp(1.25rem,4vw,6rem)] top-full z-10 grid gap-3 rounded-xl border border-rule bg-paper p-4 shadow-sm sm:left-auto sm:w-64" />
          </details>
          <ActionLink href={LANDING_COPY.signIn.href} variant="quiet">
            {LANDING_COPY.signIn.label}
          </ActionLink>
        </nav>
      </div>

      <div className={`grid gap-[clamp(1.5rem,3vw,2.5rem)] pt-[clamp(2.5rem,7vh,5rem)] pb-[clamp(1.5rem,4vh,3rem)] ${PAGE_X}`}>
        <h1 className="font-title text-[clamp(2.75rem,11vw,7.5rem)] lg:text-[clamp(4rem,6.4vw,7.5rem)]">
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

        <div className="grid gap-6 md:grid-cols-[minmax(0,46ch)_auto] md:items-end md:justify-between">
          <p className="text-lg leading-snug text-muted md:text-xl">{copy.context}</p>
          <div className="flex flex-wrap gap-3">
            <ActionLink href={copy.primaryAction.href}>{copy.primaryAction.label}</ActionLink>
            <ActionLink href={copy.secondaryAction.href} variant="quiet">
              {copy.secondaryAction.label}
            </ActionLink>
          </div>
        </div>

        <div className="grid gap-3 border-t border-rule pt-5 lg:grid-cols-[auto_minmax(0,1fr)] lg:items-baseline lg:gap-x-12">
          <p className="text-xl leading-tight font-medium md:text-2xl">
            <span className="text-muted">{copy.nextLabel}</span> {formatWeekday(next.startsAt)} {formatTime(next.startsAt)}{" "}
            <span className="text-muted">{ADDIS_ABABA_ZONE_LABEL}</span>
            <span className="block">
              {next.title}, {next.area} · {formatEtb(next.priceSantim)}
            </span>
          </p>
          <div className="grid gap-2">
            <p className="hidden text-sm font-medium text-muted lg:block">{copy.laterLabel}</p>
            <ul className="hidden flex-wrap gap-x-8 gap-y-1 tabular-nums lg:flex">
              {later.map((event) => (
                <li key={event.id}>
                  {formatShortWeekday(event.startsAt)} {formatTime(event.startsAt)} · {event.title}
                </li>
              ))}
            </ul>
            <p className="text-sm text-muted">{copy.sampleNote}</p>
          </div>
        </div>
      </div>
    </header>
  );
}
