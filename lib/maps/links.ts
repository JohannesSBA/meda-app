/**
 * Links to outside map services for one place. The only module that knows their URL formats,
 * so switching providers is a change here alone (AGENTS.md §3.2, reversibility).
 */

/** How far the small embedded map reaches from the pin, in degrees (about 400 m in Addis Ababa). */
const EMBED_SPAN = 0.004;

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
