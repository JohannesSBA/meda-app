import { getDb } from "@/lib/db/client";
import { withErrorReporting } from "@/lib/errors";
import { findProfilePicture } from "@/lib/profile/picture-queries";

/**
 * Serves an uploaded profile picture. Pictures are public, like the avatar on any profile.
 * The URL carries a version (`?v=`) that changes on every upload, so a response can be
 * cached for good.
 */
export const GET = withErrorReporting(
  { operation: "profile.serve_picture" },
  async (_request: Request, { params }: RouteContext<"/api/profile-pictures/[userId]">): Promise<Response> => {
    const { userId } = await params;
    const picture = await findProfilePicture(getDb(), userId);
    if (!picture) return new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

    return new Response(Buffer.from(picture.data), {
      headers: {
        "Content-Type": picture.contentType,
        "Content-Length": String(picture.data.byteLength),
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  },
);
