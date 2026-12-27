import type { MetadataRoute } from "next";
import { LANDING_COPY } from "@/lib/landing-copy";

const SIZES = [192, 512];

/**
 * Gives Android the logo when someone adds Meda to their home screen. The mark sits well inside
 * the tile, so the same picture works where the phone cuts it to a circle ("maskable").
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: LANDING_COPY.brand,
    description: LANDING_COPY.meta.description,
    start_url: "/",
    display: "browser",
    icons: SIZES.flatMap((size) =>
      (["any", "maskable"] as const).map((purpose) => ({
        src: `/app-icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose,
      })),
    ),
  };
}
