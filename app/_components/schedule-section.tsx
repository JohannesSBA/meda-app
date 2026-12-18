import type { EventDay } from "@/lib/events/rules";
import { LANDING_COPY } from "@/lib/landing-copy";
import { DaySchedule } from "./day-schedule";

type ScheduleSectionProps = {
  days: EventDay[];
};

const copy = LANDING_COPY.schedule;

export function ScheduleSection({ days }: ScheduleSectionProps) {
  return (
    <section
      id="schedule"
      aria-labelledby="schedule-heading"
      className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] scroll-mt-6 gap-8 px-[clamp(1.25rem,4vw,6rem)]"
    >
      <div className="grid gap-2 md:ml-[16.66%]">
        <h2 id="schedule-heading" className="font-title text-[clamp(2.25rem,4.6vw,5rem)]">
          {copy.heading}
        </h2>
        <p className="text-muted">{copy.note}</p>
      </div>
      <DaySchedule days={days} />
    </section>
  );
}
