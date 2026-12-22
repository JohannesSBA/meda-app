import type { EmailMessage } from "@/lib/email/send-email";
import { INVITE_DAYS } from "@/lib/organizations/rules";

/** The email that invites a partner's owner to set up their account (MED-17). */
export function ownerInviteEmail({ to, organizationName, link }: { to: string; organizationName: string; link: string }): EmailMessage {
  return {
    to,
    subject: `Set up ${organizationName} on Meda`,
    text: [
      "Hello,",
      "",
      `Meda has set up an account for ${organizationName}, and you're its owner.`,
      "",
      `Open this link and create your account with this email address (${to}): ${link}`,
      "",
      `The link works for ${INVITE_DAYS} days. If you weren't expecting this, you can ignore it.`,
      "",
      "Meda",
    ].join("\n"),
  };
}
