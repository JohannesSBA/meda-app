import type { LegalDocument } from "@/lib/legal/types";

/**
 * Terms of use, including the host terms from issue #87. A draft: it must be reviewed by a lawyer
 * before launch. Rules that only describe how a feature behaves belong in how-meda-works.ts; this
 * page states what people agree to and links there.
 */
export const TERMS: LegalDocument = {
  slug: "terms",
  title: "Terms and conditions",
  summary:
    "The agreement between you and Meda when you use the app to find, book, pay for or host events. This is a draft and has not yet been reviewed by a lawyer.",
  sections: [
    {
      id: "about",
      heading: "About these terms",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "Meda is a place to create, find and book events in Ethiopia. By creating an account or booking an event, you agree to these terms, the privacy policy and the rules on the How Meda works page.",
        },
        {
          kind: "p",
          text: "Meda runs the app and takes payments for paid events. Hosts run their own events. Meda is not the organizer of events hosted by other people.",
        },
        { kind: "pending", text: "The legal name and address of the company that runs Meda, and which court and laws apply to these terms." },
      ],
    },
    {
      id: "your-account",
      heading: "Your account",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Use your real name and an email address you can read. Hosts and guests rely on names to know who's coming.",
            "Keep your password to yourself. You're responsible for what's done with your account.",
            "One person per account. Don't create accounts for other people without their permission.",
            "You can delete your account at any time in Settings. What that deletes and keeps is on the How Meda works page.",
          ],
        },
      ],
    },
    {
      id: "acceptable-use",
      heading: "What you may not do",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Create fake events, or events you don't intend to run.",
            "Sell tickets for an event you don't have the right to run.",
            "Mislead guests about the date, place, price or what the event includes.",
            "Harass, threaten or discriminate against other people, including in event names, descriptions and host messages.",
            "Try to get around payment checks, booking limits, ticket codes or other people's accounts.",
            "Use Meda for anything illegal in Ethiopia.",
          ],
        },
        {
          kind: "p",
          text: "Meda may hide or remove events, remove groups, ban accounts, and pause ticket sales or payouts when we believe these rules were broken.",
        },
      ],
    },
    {
      id: "booking-and-payment",
      heading: "Booking and payment",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "Prices are in Ethiopian birr. You pay through Chapa, and Chapa's own terms also apply to the payment.",
            "A booking is confirmed only after Meda has checked the payment with Chapa.",
            "Your ticket is for you and the people you booked for. Hosts may refuse entry to a ticket that has already been checked in.",
          ],
        },
      ],
    },
    {
      id: "refunds",
      heading: "Cancellations and refunds",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "You get a full refund of what you paid Meda if you cancel before the event starts, if the host cancels, or if your payment arrived but your spots couldn't be confirmed. Refunds go back through Chapa to the way you paid. The full rules are on the How Meda works page.",
        },
        {
          kind: "p",
          text: "You can't cancel a booking for a refund once the event has started or once you've been checked in. That limit applies only to cancelling: you are still refunded if the host cancels, or if your payment arrived but your spots couldn't be confirmed, even after the start.",
        },
        {
          kind: "pending",
          text: "The buyer guarantee: a full refund if an event doesn't happen or isn't as described. It is planned, and its exact terms (how to claim and by when) aren't settled.",
        },
      ],
    },
    {
      id: "hosts",
      heading: "If you host events",
      status: "live",
      blocks: [
        {
          kind: "list",
          items: [
            "You are responsible for your event: that it happens as described, that it's safe, and that you have any permission the venue or the law requires.",
            "Keep the details right. If the time or place changes, change it on Meda so guests are told.",
            "If you can't run the event, cancel it on Meda. Guests who paid are refunded.",
            "Use guests' names and bookings only to run your event.",
          ],
        },
      ],
    },
    {
      id: "host-payouts",
      heading: "Host payouts and fees",
      status: "building",
      blocks: [
        { kind: "p", text: "These apply once host payouts are live. Hosts of paid events will be asked to accept them before their first paid event." },
        {
          kind: "list",
          items: [
            "Meda takes a fee from each paid booking. Hosts see it per event before and after guests pay.",
            "Payouts go to a bank or mobile money account in the host's own name, through Chapa.",
            "Meda may hold a host's money until after the event, and pays it out once the event has happened.",
            "Meda may hold back or take back a payout when an event is cancelled, reported, under review, or found to be fake or misleading, and use it to refund guests.",
            "New hosts may have limits on how many tickets they can sell until they have run events without complaints.",
          ],
        },
        { kind: "pending", text: "Meda's fee (5% for now), how long after an event payouts are made, and the limits for new hosts." },
      ],
    },
    {
      id: "content",
      heading: "What you post",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "You keep ownership of what you post (event details, group names, pictures, messages). You let Meda show it in the app so people can find and book your events. Don't post anything you don't have the right to share.",
        },
      ],
    },
    {
      id: "liability",
      heading: "Our responsibility",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "We work to keep Meda running and correct, but we can't promise it will always be available or free of mistakes. Hosts, not Meda, are responsible for what happens at their events. Nothing in these terms takes away rights you have under Ethiopian consumer law.",
        },
      ],
    },
    {
      id: "changes",
      heading: "Changes to these terms",
      status: "live",
      blocks: [
        {
          kind: "p",
          text: "We will update these terms as Meda changes. The date at the top shows the last change. If a change matters for bookings or payouts you already have, we'll tell you before it applies.",
        },
      ],
    },
  ],
};
