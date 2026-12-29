import { greeting, renderEmail } from "@/lib/email/layout";
import type { EmailMessage } from "@/lib/email/send-email";
import { BRAND } from "@/lib/email/theme";
import { eventFacts, type EventSummary } from "@/lib/events/email-facts";
import { formatEtb } from "@/lib/format";

type Receipt = {
  to: string;
  name: string;
  /** Null when the event is gone. */
  event: EventSummary | null;
  amountSantim: number;
  txRef: string;
  link: string;
};

/** The receipt a guest gets once Chapa has verified their payment. */
export function paymentReceiptEmail({ to, name, event, amountSantim, txRef, link }: Receipt): EmailMessage {
  const title = event?.title ?? "your event";
  return renderEmail({
    to,
    subject: `Payment received: ${title}`,
    heading: "We received your payment",
    blocks: [
      greeting(name),
      { kind: "text", text: event ? `Your spots at ${title} are confirmed. Show your ticket at the event.` : "Your spots are confirmed." },
      { kind: "facts", facts: [...(event ? eventFacts([event]) : []), { label: "Paid", value: formatEtb(amountSantim) }, { label: "Reference", value: txRef }] },
      { kind: "button", label: event ? "Open your ticket" : `Open ${BRAND}`, url: link },
    ],
    reason: `You got this email because you paid for a booking on ${BRAND}.`,
  });
}
