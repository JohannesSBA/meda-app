/**
 * Where map tiles come from. OpenStreetMap's own tiles are fine while Meda is small; their
 * usage policy asks heavy users to move to a paid or self-hosted source, which is one
 * environment variable away (NEXT_PUBLIC_MAP_TILE_URL, see .env.example).
 */
export const MAP_TILES = {
  url: process.env.NEXT_PUBLIC_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
  attribution:
    process.env.NEXT_PUBLIC_MAP_TILE_ATTRIBUTION ||
    '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  maxZoom: 19,
} as const;
