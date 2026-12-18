/**
 * Where map tiles come from (issues #28, #62).
 *
 * - With `NEXT_PUBLIC_GEOAPIFY_API_KEY` set, tiles come from Geoapify's free tier, the owner's
 *   choice for production (it allows commercial use; about 3,000 credits a day).
 * - `NEXT_PUBLIC_MAP_TILE_URL` (and `NEXT_PUBLIC_MAP_TILE_ATTRIBUTION`) override that with any other
 *   tile server.
 * - With neither, OpenStreetMap's own tiles, which are fine for development but whose usage policy
 *   asks busy apps to go elsewhere.
 *
 * All of these reach the browser, which asks the tile server directly, so the Geoapify key must be
 * restricted to Meda's domains in Geoapify's dashboard (docs/local-setup.md).
 */

export type MapTiles = { url: string; attribution: string; maxZoom: number };

type TileEnv = {
  NEXT_PUBLIC_GEOAPIFY_API_KEY?: string;
  NEXT_PUBLIC_MAP_TILE_URL?: string;
  NEXT_PUBLIC_MAP_TILE_ATTRIBUTION?: string;
};

/** Geoapify's key, when production maps use it ("" otherwise). */
export const GEOAPIFY_API_KEY = process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim() ?? "";

const OSM_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

/** Geoapify's terms require this credit on every map. */
const GEOAPIFY_ATTRIBUTION = `Powered by <a href="https://www.geoapify.com/">Geoapify</a> | &copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> ${OSM_ATTRIBUTION}`;

export function mapTiles(env: TileEnv): MapTiles {
  const url = env.NEXT_PUBLIC_MAP_TILE_URL?.trim();
  if (url) return { url, attribution: env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION?.trim() || OSM_ATTRIBUTION, maxZoom: 19 };
  const key = env.NEXT_PUBLIC_GEOAPIFY_API_KEY?.trim();
  if (key) {
    return {
      url: `https://maps.geoapify.com/v1/tile/osm-bright/{z}/{x}/{y}.png?apiKey=${encodeURIComponent(key)}`,
      attribution: GEOAPIFY_ATTRIBUTION,
      maxZoom: 19,
    };
  }
  return { url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: OSM_ATTRIBUTION, maxZoom: 19 };
}

// Each variable is named in full so Next.js can write its value into the browser bundle.
export const MAP_TILES: MapTiles = mapTiles({
  NEXT_PUBLIC_GEOAPIFY_API_KEY: process.env.NEXT_PUBLIC_GEOAPIFY_API_KEY,
  NEXT_PUBLIC_MAP_TILE_URL: process.env.NEXT_PUBLIC_MAP_TILE_URL,
  NEXT_PUBLIC_MAP_TILE_ATTRIBUTION: process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION,
});
