import type { Locale } from "@/lib/i18n/locales";
import type { MapBounds } from "@/lib/maps/bounds";

/**
 * Cities people browse events in. Events store a point, not a city, so a city is a box around its
 * centre. Adding one is a change to this list only.
 */
export const CITIES = [
  { id: "addis-ababa", name: { en: "Addis Ababa", am: "አዲስ አበባ" }, latitude: 9.0108, longitude: 38.7613 },
  { id: "adama", name: { en: "Adama", am: "አዳማ" }, latitude: 8.54, longitude: 39.27 },
  { id: "bahir-dar", name: { en: "Bahir Dar", am: "ባሕር ዳር" }, latitude: 11.5936, longitude: 37.3908 },
  { id: "dessie", name: { en: "Dessie", am: "ደሴ" }, latitude: 11.1333, longitude: 39.6333 },
  { id: "dire-dawa", name: { en: "Dire Dawa", am: "ድሬዳዋ" }, latitude: 9.5931, longitude: 41.8661 },
  { id: "gondar", name: { en: "Gondar", am: "ጎንደር" }, latitude: 12.603, longitude: 37.4521 },
  { id: "harar", name: { en: "Harar", am: "ሐረር" }, latitude: 9.3126, longitude: 42.1227 },
  { id: "hawassa", name: { en: "Hawassa", am: "ሐዋሳ" }, latitude: 7.0621, longitude: 38.4763 },
  { id: "jimma", name: { en: "Jimma", am: "ጅማ" }, latitude: 7.6667, longitude: 36.8333 },
  { id: "mekelle", name: { en: "Mekelle", am: "መቀሌ" }, latitude: 13.4967, longitude: 39.4753 },
] as const satisfies readonly { id: string; name: Record<Locale, string>; latitude: number; longitude: number }[];

export type City = (typeof CITIES)[number];
export type CityId = City["id"];

/** Remembers the city someone browses, for a year. */
export const CITY_COOKIE = "meda_city";
export const CITY_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

/** How far from its centre a city's events are, in degrees: about 27 km each way. */
const CITY_REACH_DEGREES = 0.25;

export function parseCity(value: unknown): CityId | null {
  return CITIES.find(({ id }) => id === value)?.id ?? null;
}

export function cityOf(id: CityId): City {
  return CITIES.find((city) => city.id === id) as City;
}

/** The area whose events count as this city's. */
export function cityBounds(id: CityId): MapBounds {
  const { latitude, longitude } = cityOf(id);
  return {
    south: latitude - CITY_REACH_DEGREES,
    west: longitude - CITY_REACH_DEGREES,
    north: latitude + CITY_REACH_DEGREES,
    east: longitude + CITY_REACH_DEGREES,
  };
}
