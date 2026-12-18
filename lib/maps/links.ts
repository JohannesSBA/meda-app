/**
 * Links to outside map services for one place. The only module that knows their URL formats,
 * so switching providers is a change here alone (AGENTS.md §3.2, reversibility).
 */

/** How far the small embedded map reaches from the pin, in degrees (about 400 m in Addis Ababa). */
const EMBED_SPAN = 0.004;

/**
 * The small map on an event page. With a Geoapify key (production, issue #62) it is a static
 * picture from Geoapify: one image request instead of OpenStreetMap's iframe, whose servers
 * aren't meant for production traffic. Without one, OpenStreetMap's embed.
 */
export type PlaceMap = { kind: "image"; src: string; credit: string } | { kind: "iframe"; src: string };

/** Size of the static picture, in CSS pixels; Geoapify draws it at twice that for sharp screens. */
export const PLACE_MAP_SIZE = { width: 640, height: 480 } as const;

export function placeMap(latitude: number, longitude: number, geoapifyKey: string): PlaceMap {
  if (!geoapifyKey) return { kind: "iframe", src: embeddedMapUrl(latitude, longitude) };
  const point = `lonlat:${longitude.toFixed(6)},${latitude.toFixed(6)}`;
  const params = new URLSearchParams({
    style: "osm-bright",
    width: String(PLACE_MAP_SIZE.width),
    height: String(PLACE_MAP_SIZE.height),
    scaleFactor: "2",
    center: point,
    zoom: "16",
    marker: `${point};color:#c2410c;size:large`,
    apiKey: geoapifyKey,
  });
  return { kind: "image", src: `https://maps.geoapify.com/v1/staticmap?${params}`, credit: "© OpenStreetMap contributors · Powered by Geoapify" };
}

/** OpenStreetMap's embeddable map around a pin: no JavaScript on our page, lazy-loaded in an iframe. */
export function embeddedMapUrl(latitude: number, longitude: number): string {
  const bbox = [longitude - EMBED_SPAN, latitude - EMBED_SPAN * 0.6, longitude + EMBED_SPAN, latitude + EMBED_SPAN * 0.6]
    .map((value) => value.toFixed(5))
    .join(",");
  const params = new URLSearchParams({ bbox, layer: "mapnik", marker: `${latitude.toFixed(5)},${longitude.toFixed(5)}` });
  return `https://www.openstreetmap.org/export/embed.html?${params}`;
}

/** Opens the place in Google Maps (the app on most phones), for directions. */
export function directionsUrl(latitude: number, longitude: number): string {
  const params = new URLSearchParams({ api: "1", query: `${latitude.toFixed(6)},${longitude.toFixed(6)}` });
  return `https://www.google.com/maps/search/?${params}`;
}
