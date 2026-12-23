import type { LegalDocument } from "@/lib/legal/types";

/**
 * Meda's promise to people who pay for tickets (issue #87). A draft: a lawyer must review it before
 * launch. Every promise here must match what the code does: refunds owed on cancellation
 * (lib/events/manage.ts), payouts held and sent to review (lib/payouts/release.ts), reports
 * (lib/reports). Change this page in the same PR as any of those.
 */
export const BUYER_GUARANTEE: LegalDocument = {
  slug: "buyer-guarantee",
  title: "Buyer guarantee",
  summary:
    "What Meda promises when you pay for an event: your money back if the event doesn't happen, or isn't what its page said. This is a draft and has not yet been reviewed by a lawyer.",
  sections: [
    {
      id: "promise",
      heading: "Our promise",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "When you pay for an event on Meda, you get a full refund of everything you paid, Meda's fee included, if the event doesn't happen or isn't as described. The refund goes back through Chapa to the way you paid.",
        },
        {
          kind: "p",
          text: "This covers payments made on Meda. It doesn't cover money paid to a host any other way, such as cash at the door or a bank transfer outside Meda. That includes events where the page says you pay the organizer directly: ask the organizer for that money back.",
        },
      ],
    },
    {
      id: "cancelled",
      heading: "If the event is cancelled",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "If the host cancels the event, or Meda removes it, you are owed a full refund straight away. You don't need to ask.",
            "You're told by notification and email, and Meda's team sends the refund.",
            "If you paid while Meda was pausing or checking the event, the booking isn't confirmed and the payment is owed back to you in the same way.",
          ],
        },
      ],
    },
    {
      id: "not-as-described",
      heading: "If it didn't happen, or wasn't as described",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Examples: the host didn't show up, the event was at a different place or time and the page wasn't changed, or it was very different from what its page described.",
            "Report it from the event's page, choosing what went wrong. Do it within 72 hours of the event's end. Add a note if it helps.",
            "Unless Meda approved a host to be paid at checkout, Meda holds the money and pays the host no sooner than 72 hours after the event ends. A report from a guest who booked, filed before then, makes Meda's team check the event before the host is paid. The same happens when few of the event's paid tickets were scanned at the door.",
            "If Meda finds the event didn't happen or wasn't as described, it stops the host's payout and everyone who paid for the event is owed a full refund.",
          ],
        },
        {
          kind: "pending",
          text: "How Meda handles a claim on an event whose host Meda had already approved to be paid at checkout, where the host has the money before the event.",
        },
      ],
    },
    {
      id: "not-covered",
      heading: "What isn't covered",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Changing your mind once the event has started. Before it starts, you can cancel your booking yourself and get your money back, as How Meda works explains.",
            "An event that happened as described but that you didn't enjoy.",
            "Reports that aren't true. Meda checks each one, and can ban accounts that abuse reports.",
          ],
        },
        { kind: "pending", text: "How long a refund takes to reach you. It depends on Chapa and your bank or wallet." },
      ],
    },
  ],
};
