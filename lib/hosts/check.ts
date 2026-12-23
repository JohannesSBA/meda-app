import { readFeatureFlag } from "@/lib/feature-flags/queries";
import { BOOKING_COPY } from "@/lib/booking-copy";
import { sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import type { NewEventField } from "@/lib/events/new-event";
import { loadSellingFacts } from "@/lib/hosts/queries";
import { decidePaidEvent, readHostCapPolicy, type HostCapPolicy } from "@/lib/hosts/selling";
import { sellingErrors } from "@/lib/hosts/selling-errors";
import type { Locale } from "@/lib/i18n/locales";

/**
 * Checks, inside the caller's transaction, that the host may put this event on sale (issue #83).
 * A per-host lock makes two publishes at once count each other, so together they can't pass the cap.
 * Returns null when it may, or the form errors to show.
 */
export async function checkHostCanSell(
  tx: Database,
  {
    hostId,
    actorId = hostId,
    input,
    dates = 1,
    exceptEventIds,
    now,
    locale,
    policy = readHostCapPolicy(),
  }: { hostId: string; /** Who is publishing, when a partner's staff act for its owner (MED-18). */ actorId?: string; input: { capacity: number; priceSantim: number }; /** How many events go on sale with it: a series' dates count together (MED-53). */ dates?: number; exceptEventIds?: string[]; now: Date; locale?: Locale; policy?: HostCapPolicy },
): Promise<Partial<Record<NewEventField, string>> | null> {
  if (input.priceSantim <= 0) return null;
  if (!(await readFeatureFlag(tx, "chapa_payments"))) return { priceEtb: BOOKING_COPY[locale ?? "en"].paymentsUnavailable };
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"host-selling:" + hostId}))`);
  const decision = decidePaidEvent({ capacity: input.capacity * dates, priceSantim: input.priceSantim }, await loadSellingFacts(tx, { hostId, exceptEventIds, policy, now }));
  return decision.ok ? null : sellingErrors(decision, { locale, isOwnAccount: actorId === hostId, dates });
}
