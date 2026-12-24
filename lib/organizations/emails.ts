import type { EmailMessage } from "@/lib/email/send-email";
import { INVITE_DAYS, type OrganizationRole, type StaffRole } from "@/lib/organizations/rules";

const ROLE_NAMES: Record<StaffRole, string> = { manager: "a manager", receptionist: "a receptionist", accountant: "an accountant" };

/** The email that invites someone to set up their account with a partner: its owner (MED-17) or its staff (MED-18). */
export function inviteEmail({ to, role, organizationName, link }: { to: string; role: OrganizationRole; organizationName: string; link: string }): EmailMessage {
  return {
    to,
    subject: role === "owner" ? `Set up ${organizationName} on Meda` : `Join ${organizationName} on Meda`,
    text: [
      "Hello,",
      "",
      role === "owner"
        ? `Meda has set up an account for ${organizationName}, and you're its owner.`
        : `${organizationName} uses Meda for its events and bookings, and invited you to its staff as ${ROLE_NAMES[role]}.`,
      "",
      `Open this link and create your account with this email address (${to}): ${link}`,
      "",
      `The link works for ${INVITE_DAYS} days. If you weren't expecting this, you can ignore it.`,
      "",
      "Meda",
    ].join("\n"),
  };
}
