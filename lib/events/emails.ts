import { greeting, renderEmail } from "@/lib/email/layout";
import type { EmailMessage } from "@/lib/email/send-email";
import { eventFacts, type EventDates, type EventSummary } from "@/lib/events/email-facts";

const BOOKED = "You got this email because you booked this event.";

/** To a guest when the host moved the time or the place of an event they booked, or of several dates of a recurring one. */
export function eventChangedEmail({ to, name, events, link }: { to: string; name: string; events: EventDates; link: string }): EmailMessage {
  const [{ title }] = events;
  return renderEmail({
    to,
    subject: `Changed: ${title}`,
    heading: `${title} has changed`,
    blocks: [
      greeting(name),
      { kind: "text", text: "The host changed the time or the place. It's now:" },
      { kind: "facts", facts: eventFacts(events) },
      { kind: "text", text: `If you can't make it, cancel your ${events.length > 1 ? "bookings" : "booking"} on the event's page.` },
      { kind: "button", label: "See the event", url: link },
    ],
    reason: BOOKED,
  });
}

/**
 * To a guest when the host cancelled an event they booked, or several dates of a recurring one.
 * `link` is where to look for another event, or null while there is nothing public to browse.
 */
export function eventCancelledEmail({ to, name, events, paid, link }: { to: string; name: string; events: EventDates; paid: boolean; link: string | null }): EmailMessage {
  const [{ title }] = events;
  return renderEmail({
    to,
    subject: `Cancelled: ${title}`,
    heading: `${title} is cancelled`,
    blocks: [
      greeting(name),
      { kind: "text", text: `The host cancelled this event, so your ${events.length > 1 ? "bookings are" : "booking is"} cancelled too.` },
      { kind: "facts", facts: eventFacts(events) },
      ...(paid ? [{ kind: "text", text: "You paid for it, so you'll be refunded. The Meda team has been told." } as const] : []),
      ...(link ? [{ kind: "button", label: "Find another event", url: link } as const] : []),
    ],
    reason: BOOKED,
  });
}

/** A short note from the host to everyone booked. */
export function hostMessageEmail({ to, name, event, note, link }: { to: string; name: string; event: EventSummary; note: string; link: string }): EmailMessage {
  return renderEmail({
    to,
    subject: `Message about ${event.title}`,
    heading: `A message about ${event.title}`,
    blocks: [
      greeting(name),
      { kind: "text", text: "The host wrote to everyone who booked:" },
      { kind: "quote", text: note },
      { kind: "facts", facts: eventFacts([event]) },
      { kind: "button", label: "See the event", url: link },
    ],
    reason: BOOKED,
  });
}

/** Longest note a host can send, so it stays a note (and an email, not a newsletter). */
export const HOST_MESSAGE_MAX = 500;
