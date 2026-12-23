import type { EmailMessage } from "@/lib/email/send-email";
import type { EventPayment } from "@/lib/events/payment";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTime } from "@/lib/format";

/** The email a guest gets once their booking is confirmed. Pure, so it is easy to test and translate. */
export function bookingConfirmedEmail({
  to,
  name,
  event,
  spots,
  totalSantim,
  payment,
  link,
}: {
  to: string;
  name: string;
  event: { title: string; startsAt: Date; venue: string; area: string };
  spots: number;
  totalSantim: number;
  /** Paid on Meda, or still to pay the partner directly (MED-35). */
  payment: EventPayment;
  link: string;
}): EmailMessage {
  const iso = event.startsAt.toISOString();
  const when = `${formatShortDate(iso)}, ${formatTime(iso)} ${ADDIS_ABABA_ZONE_LABEL}`;
  const spotWord = spots === 1 ? "1 spot" : `${spots} spots`;
  const money = payment === "direct" ? `To pay: ${formatEtb(totalSantim)}, straight to the organizer. Meda doesn't collect or refund it.` : `Paid: ${formatEtb(totalSantim)}`;
  const paid = totalSantim > 0 ? `\n${money}` : "";
  return {
    to,
    subject: `You're booked: ${event.title}`,
    text: [
      `Hi ${name.trim() || "there"},`,
      "",
      `You have ${spotWord} at ${event.title}.`,
      `When: ${when}`,
      `Where: ${event.venue}, ${event.area}${paid}`,
      "",
      `Your ticket (show it at the event, or cancel from there): ${link}`,
      "",
      "Meda",
    ].join("\n"),
  };
}
