import Link from "next/link";
import { SECTION, SECTION_TITLE } from "@/app/_components/section-styles";
import { SampleCard } from "@/app/_components/sample-card";
import { TEXT_LINK } from "@/components/ui/link-styles";
import type { EventListing } from "@/lib/events/rules";
import { LANDING_COPY } from "@/lib/landing-copy";
import { EVENT_SEARCH_PATH } from "@/lib/routes";

const copy = LANDING_COPY.schedule;

/** What a week on Meda looks like, right under the opening. */
export function ScheduleSection({ events }: { events: EventListing[] }) {
  return (
    <section id="schedule" aria-labelledby="schedule-heading" className={SECTION}>
      <div className="grid gap-1.5">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 id="schedule-heading" className={SECTION_TITLE}>
            {copy.heading}
          </h2>
          <Link href={EVENT_SEARCH_PATH} className={`${TEXT_LINK} tap-area text-base`}>
            {copy.all}
          </Link>
        </div>
        <p className="text-base text-muted">{copy.note}</p>
      </div>
      <ul className="grid gap-x-6 gap-y-5 sm:grid-cols-2 sm:gap-y-10 lg:grid-cols-3">
        {events.map((event) => (
          <li key={event.id}>
            <SampleCard event={event} />
          </li>
        ))}
      </ul>
    </section>
  );
}
