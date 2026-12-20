import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import type { NewEventField } from "@/lib/events/new-event";
import { formatEtb } from "@/lib/format";
import type { SellingDecision } from "@/lib/hosts/selling";
import { DEFAULT_LOCALE, type Locale } from "@/lib/i18n/locales";

/** The form errors for a refused paid event (issue #83), on the field the host should change. */
export function sellingErrors(decision: Extract<SellingDecision, { ok: false }>, locale: Locale = DEFAULT_LOCALE): Partial<Record<NewEventField, string>> {
  const errors = EVENT_FORM_COPY[locale].errors;
  switch (decision.reason) {
    case "needs-host-terms":
      return { priceEtb: errors.needsHostTerms };
    case "needs-payout-account":
      return { priceEtb: errors.needsPayoutAccount };
    case "payout-name-mismatch":
      return { priceEtb: errors.payoutNameMismatch };
    case "over-ticket-cap": {
      const cap = decision.caps?.tickets ?? 0;
      return { capacity: errors.overTicketCap(Math.max(cap - decision.openSpots, 0), cap) };
    }
    case "over-sales-cap": {
      const cap = decision.caps?.salesSantim ?? 0;
      return { priceEtb: errors.overSalesCap(formatEtb(Math.max(cap - decision.openSalesSantim, 0), locale), formatEtb(cap, locale)) };
    }
  }
}
