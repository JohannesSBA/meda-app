import "server-only";
import { isBanned } from "@/lib/admin/queries";
import { getDb } from "@/lib/db/client";

/**
 * True when a Meda admin banned this account (issue #80). The auth layer asks on every signed-in
 * request, because Neon Auth's signed cookie cache can keep a banned person's session alive for
 * minutes after the ban.
 */
export async function isAccountBanned(userId: string): Promise<boolean> {
  return isBanned(getDb(), userId);
}
