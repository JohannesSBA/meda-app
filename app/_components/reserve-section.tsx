import type { EventListing } from "@/lib/events/rules";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatTime, formatWeekday } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";
import { SpotPicker } from "./spot-picker";

type ReserveSectionProps = {
  event: EventListing;
};

const copy = LANDING_COPY.reserve;

/** The chosen event and the booking control, held together. */
export function ReserveSection({ event }: ReserveSectionProps) {
  return (
    <section
      id="reserve"
      aria-labelledby="reserve-heading"
      className="mx-auto grid w-full max-w-[110rem] grid-cols-[minmax(0,1fr)] gap-6 px-[clamp(1.25rem,4vw,6rem)] md:grid-cols-6"
    >
      <div className="grid gap-6 md:col-span-4 md:col-start-2">
        <div className="grid gap-2">
          <h2 id="reserve-heading" className="font-title text-[clamp(2.25rem,4.6vw,5rem)]">
            {copy.heading}
          </h2>
          <p className="text-lg leading-snug md:text-xl">
            {event.title}, {event.venue}. {formatWeekday(event.startsAt)} {formatTime(event.startsAt)} {ADDIS_ABABA_ZONE_LABEL} ·{" "}
            {formatEtb(event.priceSantim)} {LANDING_COPY.detail.perSpot}
          </p>
        </div>
        <SpotPicker event={event} />
      </div>
    </section>
  );
}
