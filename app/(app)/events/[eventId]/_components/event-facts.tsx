import type { ComponentType, ReactNode } from "react";
import { CalendarIcon, GuestsIcon, PinIcon, TicketIcon } from "@/app/(app)/_components/icons";
import { TEXT_LINK } from "@/components/ui/link-styles";
import type { EventRow } from "@/lib/db/schema";
import { EVENT_PAGE_COPY } from "@/lib/event-page-copy";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTimeRange } from "@/lib/format";
import type { Locale } from "@/lib/i18n/locales";
import { directionsUrl } from "@/lib/maps/links";

function Fact({ Icon, label, children }: { Icon: ComponentType<{ className?: string }>; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <dt className="pt-0.5">
        <Icon className="size-6 text-muted" />
        <span className="sr-only">{label}</span>
      </dt>
      <dd className="min-w-0 text-lg leading-snug font-medium break-words">{children}</dd>
    </div>
  );
}

/** When, where, what it costs and how full it is: what someone needs to decide to go. */
export function EventFacts({
  event,
  spotsLeft,
  locale,
}: {
  event: Pick<EventRow, "startsAt" | "durationMinutes" | "venue" | "area" | "latitude" | "longitude" | "priceSantim" | "capacity">;
  spotsLeft: number;
  locale: Locale;
}) {
  const copy = EVENT_PAGE_COPY[locale];
  const iso = event.startsAt.toISOString();
  return (
    <dl className="grid gap-x-8 gap-y-3.5 sm:grid-cols-2">
      <Fact Icon={CalendarIcon} label={copy.when}>
        <time dateTime={iso}>
          {formatShortDate(iso, locale)}, {formatTimeRange(iso, event.durationMinutes, locale)} {ADDIS_ABABA_ZONE_LABEL}
        </time>
      </Fact>
      <Fact Icon={PinIcon} label={copy.where}>
        {event.venue}, {event.area}
        <a href={directionsUrl(event.latitude, event.longitude)} target="_blank" rel="noopener noreferrer" className={`${TEXT_LINK} tap-area block w-fit text-base`}>
          {copy.directions}
        </a>
      </Fact>
      <Fact Icon={TicketIcon} label={copy.price}>
        {copy.pricePerSpot(event.priceSantim)}
      </Fact>
      <Fact Icon={GuestsIcon} label={copy.spots}>
        {copy.spotsLeft(spotsLeft, event.capacity)}
      </Fact>
    </dl>
  );
}
