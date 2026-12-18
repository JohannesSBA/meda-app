import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { storedPictureFiles } from "@/lib/db/schema";
import { withErrorReporting } from "@/lib/errors";
import { isPictureKey } from "@/lib/pictures/rules";
import { PICTURE_CACHE_CONTROL } from "@/lib/pictures/store";
import { PICTURE_STORAGE } from "@/lib/pictures/service";

const NOT_FOUND = () => new Response(null, { status: 404, headers: { "Cache-Control": "no-store" } });

/**
 * Serves event and group pictures kept in Postgres (PICTURE_STORAGE=database, local work and
 * tests only). With Neon object storage, pages link the bucket directly and this answers 404.
 */
export const GET = withErrorReporting(
  { operation: "pictures.serve" },
  async (_request: Request, { params }: { params: Promise<{ key: string[] }> }): Promise<Response> => {
    if (PICTURE_STORAGE.driver !== "database") return NOT_FOUND();
    const key = (await params).key.join("/");
    if (!isPictureKey(key)) return NOT_FOUND();
    const [file] = await getDb().select().from(storedPictureFiles).where(eq(storedPictureFiles.key, key));
    if (!file) return NOT_FOUND();
    return new Response(Buffer.from(file.data), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Length": String(file.data.byteLength),
        "Cache-Control": PICTURE_CACHE_CONTROL,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  },
);
