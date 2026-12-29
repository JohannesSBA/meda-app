import Link from "next/link";
import { EVENT_CATEGORIES } from "@/lib/events/categories";
import { FILTER_PARAMS } from "@/lib/events/filters";
import { LANDING_COPY } from "@/lib/landing-copy";
import { EVENT_SEARCH_PATH } from "@/lib/routes";
import { TopographyBand } from "./topography-band";

const copy = LANDING_COPY.kinds;

/** "Something else" is a catch-all for the form, not something to browse for. */
const SHOWN = EVENT_CATEGORIES.filter((category) => category.id !== "other");

/** The range of events Meda lists, each category one step from its upcoming events (issue #47). */
export function KindsSection() {
  return (
    <section id="kinds" aria-labelledby="kinds-heading" className="grid scroll-mt-6 gap-[clamp(2rem,4vw,4rem)]">
      <TopographyBand />
      <div className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] gap-8 px-[clamp(1.25rem,4vw,6rem)] md:grid-cols-6 md:gap-x-8">
        <div className="grid content-start gap-4 md:col-span-2 md:col-start-2">
          <h2 id="kinds-heading" className="font-title text-[clamp(2.25rem,4.6vw,5rem)]">
            {copy.heading}
          </h2>
          <p className="max-w-[40ch] text-lg leading-snug md:text-xl">{copy.body}</p>
        </div>
        <ul className="grid gap-x-8 sm:grid-cols-2 md:col-span-3">
          {SHOWN.map((category) => (
            <li key={category.id} className="grid gap-1 border-t border-rule py-4">
              <Link
                href={`${EVENT_SEARCH_PATH}?${FILTER_PARAMS.kind}=${category.id}`}
                aria-label={copy.linkLabel(category.label)}
                className="tap-area font-title w-fit rounded-sm text-2xl underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink md:text-3xl"
              >
                {category.label}
              </Link>
              <p className="text-base text-muted">{category.kinds.join(", ")}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
