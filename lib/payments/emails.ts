import type { EmailMessage } from "@/lib/email/send-email";
import { formatEtb } from "@/lib/format";

/** The receipt a guest gets once Chapa has verified their payment. */
export function paymentReceiptEmail({
  to,
  name,
  eventTitle,
  amountSantim,
  txRef,
  link,
}: {
  to: string;
  name: string;
  eventTitle: string;
  amountSantim: number;
  txRef: string;
  link: string;
}): EmailMessage {
  return {
    to,
    subject: `Payment received: ${eventTitle}`,
    text: [
      `Hi ${name.trim() || "there"},`,
      "",
      `We received ${formatEtb(amountSantim)} for ${eventTitle}. Your spots are confirmed.`,
      `Reference: ${txRef}`,
      "",
      `Your ticket (show it at the event): ${link}`,
      "",
      "Meda",
    ].join("\n"),
  };
}
