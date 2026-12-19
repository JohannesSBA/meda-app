import "server-only";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { getSignedInSession } from "@/lib/auth/server";
import { getLocale } from "@/lib/i18n/server";

/**
 * While a Meda admin views Meda as someone (issue #80, part 2), they can look but not touch money
 * or the account: paying, booking, cancelling a booking, payout accounts, changing, messaging or
 * cancelling a hosted event (which owes guests refunds), the password and deleting the account
 * are refused. Actions that do those call this first and return its message
 * as their error when it isn't null. Checked on the server, so a crafted request is refused too.
 */
export async function blockedWhileViewingAs(): Promise<string | null> {
  const session = await getSignedInSession();
  if (!session?.impersonatedBy) return null;
  return ADMIN_COPY[await getLocale()].viewing.blocked;
}
