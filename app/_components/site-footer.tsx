import Link from "next/link";
import type { Locale } from "@/lib/i18n/locales";
import { getLocale } from "@/lib/i18n/server";
import { LEGAL_COPY } from "@/lib/legal-copy";
import { LEGAL_SLUGS } from "@/lib/legal/types";
import { legalPath } from "@/lib/routes";

const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink";

/**
 * The footer on every screen: the policy pages (lib/legal) and contact, then Meda's line. Takes
 * the locale as a prop so the static landing page can render it in English without reading a cookie.
 */
export function SiteFooter({ locale }: { locale: Locale }) {
  const copy = LEGAL_COPY[locale].footer;
  return (
    <footer className="mx-auto mt-auto grid w-full max-w-[110rem] gap-3 px-[clamp(1rem,4vw,6rem)] pt-10 pb-6 text-sm text-muted md:gap-5 md:py-8 md:text-base">
      <nav aria-label={copy.label}>
        <ul className="flex flex-wrap gap-x-5 gap-y-0 md:gap-x-6">
          {LEGAL_SLUGS.map((slug) => (
            <li key={slug}>
              <Link href={legalPath(slug)} className={`inline-flex min-h-8 items-center rounded-sm text-ink underline-offset-4 hover:underline ${FOCUS}`}>
                {copy.links[slug]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <div className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
        <p>{copy.line}</p>
        <p className="hidden md:block">{copy.time}</p>
      </div>
    </footer>
  );
}

/** The footer in the reader's language. Reads a cookie, so render it inside <Suspense>. */
export async function ReaderSiteFooter() {
  return <SiteFooter locale={await getLocale()} />;
}
