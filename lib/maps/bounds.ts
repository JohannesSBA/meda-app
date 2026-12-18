/** A rectangle on the map: what the visitor can currently see. */
export type MapBounds = { south: number; west: number; north: number; east: number };

/**
 * Widest area one request may cover, in degrees. Roughly all of Ethiopia; beyond that the map is
 * too zoomed out for pins to mean much, and the query would scan too much (AGENTS.md §10).
 */
export const MAX_BOUNDS_SPAN_DEGREES = 15;

/** Most events one map request returns, soonest first. */
export const MAP_EVENTS_LIMIT = 200;

/**
 * Reads "south,west,north,east" (the `bbox` query parameter). Null when it's malformed, out of
 * range, inverted or wider than MAX_BOUNDS_SPAN_DEGREES. Areas across the antimeridian aren't
 * supported (Meda is in Ethiopia).
 */
export function parseBounds(value: string | null | undefined): MapBounds | null {
  if (!value) return null;
  const parts = value.split(",");
  if (parts.length !== 4 || parts.some((part) => !/^-?\d{1,3}(\.\d+)?$/.test(part.trim()))) return null;
  const [south, west, north, east] = parts.map(Number);
  if (Math.abs(south) > 90 || Math.abs(north) > 90 || Math.abs(west) > 180 || Math.abs(east) > 180) return null;
  if (south >= north || west >= east) return null;
  if (north - south > MAX_BOUNDS_SPAN_DEGREES || east - west > MAX_BOUNDS_SPAN_DEGREES) return null;
  return { south, west, north, east };
}

/** The `bbox` parameter for bounds, rounded so nearby views share a cache entry. */
export function formatBounds({ south, west, north, east }: MapBounds): string {
  return [south, west, north, east].map((value) => value.toFixed(4)).join(",");
}
