import "server-only";
import { isShutOut } from "@/lib/admin/queries";
import { getDb } from "@/lib/db/client";

/**
 * True when a Meda admin banned or deleted this account (issue #80). The auth layer asks on every
 * signed-in request, because Neon Auth's signed cookie cache can keep the session alive for
 * minutes after Neon revoked it.
 */
export async function isAccountShutOut(userId: string): Promise<boolean> {
  return isShutOut(getDb(), userId);
}
