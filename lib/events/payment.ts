/** How guests pay for an event (MED-35). Pure, so the form uses it too. */
export const EVENT_PAYMENTS = ["online", "direct"] as const;
/** `online` goes through Meda and Chapa. `direct` goes straight to the partner, and Meda never holds it. */
export type EventPayment = (typeof EVENT_PAYMENTS)[number];

type Priced = { priceSantim: number; payment?: EventPayment };

/**
 * What a spot costs through Meda: nothing when guests pay the partner directly. The checks that
 * guard money Meda handles (Chapa on or off, selling caps, red flags) ask about this, not the price.
 */
export function onlinePriceSantim(event: Priced): number {
  return event.payment === "direct" ? 0 : event.priceSantim;
}
