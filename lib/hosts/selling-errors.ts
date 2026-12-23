import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import type { NewEventField } from "@/lib/events/new-event";
import { formatEtb } from "@/lib/format";
import type { SellingDecision } from "@/lib/hosts/selling";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/** Reasons about the payout account and terms, not about this event. */
const ACCOUNT_REASONS: ReadonlySet<string> = new Set(["needs-host-terms", "needs-payout-account", "payout-name-mismatch"]);

/**
 * The form errors for a refused paid event (issue #83), on the field the host should change.
 * `isOwnAccount` is false when a partner's staff publish: only the owner can fix the terms and bank account.
 */
export function sellingErrors(
  decision: Extract<SellingDecision, { ok: false }>,
  { locale = DEFAULT_LOCALE, isOwnAccount, dates = 1 }: { locale?: Locale; isOwnAccount: boolean; dates?: number },
): Partial<Record<NewEventField, string>> {
  const errors = EVENT_FORM_COPY[locale].errors;
  if (!isOwnAccount && ACCOUNT_REASONS.has(decision.reason)) return { priceEtb: errors.needsOwner };
  switch (decision.reason) {
    case "needs-host-terms":
      return { priceEtb: errors.needsHostTerms };
    case "needs-payout-account":
      return { priceEtb: errors.needsPayoutAccount };
    case "payout-name-mismatch":
      return { priceEtb: errors.payoutNameMismatch };
    case "over-ticket-cap": {
      const cap = decision.caps?.tickets ?? 0;
      return { capacity: dates > 1 ? errors.seriesOverCap(dates, EVENT_FORM_COPY[locale].spots(cap)) : errors.overTicketCap(Math.max(cap - decision.openSpots, 0), cap) };
    }
    case "over-sales-cap": {
      const cap = decision.caps?.salesSantim ?? 0;
      const most = formatEtb(cap, locale);
      return { priceEtb: dates > 1 ? errors.seriesOverCap(dates, most) : errors.overSalesCap(formatEtb(Math.max(cap - decision.openSalesSantim, 0), locale), most) };
    }
  }
}
