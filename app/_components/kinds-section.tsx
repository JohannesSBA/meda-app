import Link from "next/link";
import { CoverArt } from "@/app/(app)/_components/cover-art";
import { SECTION, SECTION_TITLE } from "@/app/_components/section-styles";
import { EVENT_CATEGORIES } from "@/lib/events/categories";
import { FILTER_PARAMS } from "@/lib/events/filters";
import { LANDING_COPY } from "@/lib/landing-copy";
import { EVENT_SEARCH_PATH } from "@/lib/routes";

const copy = LANDING_COPY.kinds;

/** "Something else" is a catch-all for the form, not something to browse for. */
const SHOWN = EVENT_CATEGORIES.filter((category) => category.id !== "other");

/** The range of events Meda lists, each category one step from its upcoming events (issue #47). */
export function KindsSection() {
  return (
    <section id="kinds" aria-labelledby="kinds-heading" className={SECTION}>
      <h2 id="kinds-heading" className={SECTION_TITLE}>
        {copy.heading}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 md:gap-4">
        {SHOWN.map((category) => (
          <li
            key={category.id}
            className="group relative flex items-center gap-4 rounded-xl bg-raised p-3 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-ink"
          >
            <CoverArt kind={category.kinds[0]} className="size-14 rounded-lg md:size-16" iconClassName="size-7 md:size-8" />
            <span className="grid min-w-0 gap-0.5">
              <Link
                href={`${EVENT_SEARCH_PATH}?${FILTER_PARAMS.kind}=${category.id}`}
                aria-label={copy.linkLabel(category.label)}
                className="text-lg leading-snug font-semibold underline-offset-4 outline-none after:absolute after:inset-0 group-hover:underline"
              >
                {category.label}
              </Link>
              <span className="text-base leading-snug text-muted">{category.kinds.slice(0, 3).join(", ")}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
