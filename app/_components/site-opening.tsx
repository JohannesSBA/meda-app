import Link from "next/link";
import { ActionLink } from "@/components/ui/action-link";
import { Brand } from "@/components/ui/brand";
import { LANDING_COPY } from "@/lib/landing-copy";
import { KindBoard } from "@/app/_components/kind-board";
import { PAGE_X } from "@/app/_components/section-styles";

const copy = LANDING_COPY.opening;

const NAV_LINK =
  "rounded-sm underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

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
 * Meda is and the two actions. Sized so that the week's events already show under it.
 */
export function SiteOpening() {
  return (
    <header className="mx-auto grid w-full max-w-[110rem]">
      <div className={`relative flex items-center justify-between gap-6 py-3 md:py-5 ${PAGE_X}`}>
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

      <div className={`grid gap-[clamp(1.5rem,3vw,2.5rem)] pt-6 pb-10 md:pt-14 md:pb-20 ${PAGE_X}`}>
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
      </div>
    </header>
  );
}
