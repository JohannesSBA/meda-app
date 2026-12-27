import { greeting, renderEmail, type EmailFact } from "@/lib/email/layout";
import type { EmailMessage } from "@/lib/email/send-email";
import { BRAND } from "@/lib/email/theme";
import { eventFacts, type EventSummary } from "@/lib/events/email-facts";
import type { EventPayment } from "@/lib/events/payment";
import { formatEtb } from "@/lib/format";

type Confirmation = {
  to: string;
  name: string;
  event: EventSummary;
  spots: number;
  totalSantim: number;
  /** Paid on Meda, or still to pay the partner directly (MED-35). */
  payment: EventPayment;
  link: string;
};

/** The email a guest gets once their booking is confirmed. Pure, so it is easy to test and translate. */
export function bookingConfirmedEmail({ to, name, event, spots, totalSantim, payment, link }: Confirmation): EmailMessage {
  const paysOrganizer = totalSantim > 0 && payment === "direct";
  const money: EmailFact[] = totalSantim > 0 ? [{ label: paysOrganizer ? "To pay" : "Paid", value: formatEtb(totalSantim) }] : [];
  return renderEmail({
    to,
    subject: `You're booked: ${event.title}`,
    heading: `You're booked for ${event.title}`,
    blocks: [
      greeting(name),
      { kind: "text", text: `You have ${spots === 1 ? "1 spot" : `${spots} spots`}. Show your ticket at the event. You can also cancel from there.` },
      { kind: "facts", facts: [...eventFacts([event]), ...money] },
      ...(paysOrganizer ? [{ kind: "text", text: `You pay the organizer directly. ${BRAND} doesn't collect or refund it.` } as const] : []),
      { kind: "button", label: "Open your ticket", url: link },
    ],
    reason: "You got this email because you booked this event.",
  });
}
