import type { EmailMessage } from "@/lib/email/send-email";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatShortDate, formatTime } from "@/lib/format";

/** The email a guest gets once their booking is confirmed. Pure, so it is easy to test and translate. */
export function bookingConfirmedEmail({
  to,
  name,
  event,
  spots,
  totalSantim,
  link,
}: {
  to: string;
  name: string;
  event: { title: string; startsAt: Date; venue: string; area: string };
  spots: number;
  totalSantim: number;
  link: string;
}): EmailMessage {
  const iso = event.startsAt.toISOString();
  const when = `${formatShortDate(iso)}, ${formatTime(iso)} ${ADDIS_ABABA_ZONE_LABEL}`;
  const spotWord = spots === 1 ? "1 spot" : `${spots} spots`;
  const paid = totalSantim > 0 ? `\nPaid: ${formatEtb(totalSantim)}` : "";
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
