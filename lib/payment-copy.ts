/** Words on the page Chapa returns to, in one place so they can be translated later. */
export const PAYMENT_RETURN_COPY = {
  metaTitle: "Your payment · Meda",
  checking: "Checking your payment with Chapa",
  paid: { title: "Payment received", body: "Your spots are confirmed. We've emailed you a receipt." },
  refund_due: {
    title: "Payment received, but the spots are gone",
    body: "Your hold ended before the payment arrived and the event filled up. We'll refund you; the Meda team has been told.",
  },
  pending: { title: "Chapa is still processing your payment", body: "This can take a minute. Check again shortly.", retry: "Check again" },
  failed: { title: "Your payment didn't go through", body: "Nothing was charged for these spots. Open the event to try again while your hold lasts." },
  unknown: { title: "We couldn't find that payment", body: "The link may be wrong. Your events show what you've booked." },
  error: {
    title: "We couldn't check your payment",
    body: "Chapa didn't answer us just now. If you paid, your spots are safe: we'll confirm them as soon as Chapa does. Try again in a moment.",
    retry: "Try again",
  },
  toEvent: "Open the event",
  yourEvents: "See your events",
} as const;
