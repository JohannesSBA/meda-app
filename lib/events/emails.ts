import type { EmailMessage } from "@/lib/email/send-email";
import { ADDIS_ABABA_ZONE_LABEL, formatShortDate, formatTime } from "@/lib/format";

type EventSummary = { title: string; startsAt: Date; venue: string; area: string };

function when(event: EventSummary): string {
  const iso = event.startsAt.toISOString();
  return `${formatShortDate(iso)}, ${formatTime(iso)} ${ADDIS_ABABA_ZONE_LABEL}`;
}

function greet(name: string): string {
  return `Hi ${name.trim() || "there"},`;
}

/** To a guest when the host moved the time or the place of an event they booked. */
export function eventChangedEmail({ to, name, event, link }: { to: string; name: string; event: EventSummary; link: string }): EmailMessage {
  return {
    to,
    subject: `Changed: ${event.title}`,
    text: [greet(name), "", `The host changed ${event.title}. It's now:`, `When: ${when(event)}`, `Where: ${event.venue}, ${event.area}`, "", `If you can't make it, cancel here: ${link}`, "", "Meda"].join("\n"),
  };
}

/** To a guest when the host cancelled an event they booked. */
export function eventCancelledEmail({ to, name, event, paid, link }: { to: string; name: string; event: EventSummary; paid: boolean; link: string }): EmailMessage {
  return {
    to,
    subject: `Cancelled: ${event.title}`,
    text: [
      greet(name),
      "",
      `The host cancelled ${event.title} (${when(event)}). Your booking is cancelled.`,
      ...(paid ? ["You paid for it, so you'll be refunded. The Meda team has been told."] : []),
      "",
      `Find another event: ${link}`,
      "",
      "Meda",
    ].join("\n"),
  };
}

/** A short note from the host to everyone booked. */
export function hostMessageEmail({ to, name, event, note, link }: { to: string; name: string; event: EventSummary; note: string; link: string }): EmailMessage {
  return {
    to,
    subject: `Message about ${event.title}`,
    text: [greet(name), "", `The host of ${event.title} (${when(event)}) says:`, "", note, "", `See the event: ${link}`, "", "Meda"].join("\n"),
  };
}

/** Longest note a host can send, so it stays a note (and an email, not a newsletter). */
export const HOST_MESSAGE_MAX = 500;
