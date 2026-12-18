import type { MapEvent } from "@/lib/events/queries";
import { spotsLeft } from "@/lib/events/rules";
import { eventPath } from "@/lib/routes";

/** One pin as the browser receives it: plain JSON, no database types. */
export type MapPin = {
  id: string;
  title: string;
  kind: string;
  venue: string;
  area: string;
  latitude: number;
  longitude: number;
  /** UTC, ISO 8601. */
  startsAt: string;
  durationMinutes: number;
  priceSantim: number;
  spotsLeft: number;
  href: string;
};

export function toMapPin(event: MapEvent): MapPin {
  return {
    id: event.id,
    title: event.title,
    kind: event.kind,
    venue: event.venue,
    area: event.area,
    latitude: event.latitude,
    longitude: event.longitude,
    startsAt: event.startsAt.toISOString(),
    durationMinutes: event.durationMinutes,
    priceSantim: event.priceSantim,
    spotsLeft: spotsLeft(event.capacity, event.spotsTaken),
    href: eventPath(event.id),
  };
}
