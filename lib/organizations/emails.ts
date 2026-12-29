import { renderEmail } from "@/lib/email/layout";
import type { EmailMessage } from "@/lib/email/send-email";
import { BRAND } from "@/lib/email/theme";
import { INVITE_DAYS, type OrganizationRole, type StaffRole } from "@/lib/organizations/rules";

const ROLE_NAMES: Record<StaffRole, string> = { manager: "a manager", receptionist: "a receptionist", accountant: "an accountant" };

/** The email that invites someone to set up their account with a partner: its owner (MED-17) or its staff (MED-18). */
export function inviteEmail({ to, role, organizationName, link }: { to: string; role: OrganizationRole; organizationName: string; link: string }): EmailMessage {
  const isOwner = role === "owner";
  const heading = `${isOwner ? "Set up" : "Join"} ${organizationName} on ${BRAND}`;
  return renderEmail({
    to,
    subject: heading,
    heading,
    blocks: [
      {
        kind: "text",
        text: isOwner
          ? `${BRAND} has set up an account for ${organizationName}, and you're its owner.`
          : `${organizationName} uses ${BRAND} for its events and bookings, and invited you to its staff as ${ROLE_NAMES[role]}.`,
      },
      { kind: "text", text: `Create your account, confirm your email, then ${isOwner ? "start setting up" : "join"}. Use this email address:` },
      { kind: "facts", facts: [{ label: "Email", value: to }, { label: "Link works", value: `for ${INVITE_DAYS} days` }] },
      { kind: "button", label: "Create your account", url: link },
      { kind: "text", text: "If you weren't expecting this, you can ignore it." },
    ],
    reason: isOwner ? `You got this email because ${BRAND} set up ${organizationName} with this address.` : `You got this email because ${organizationName} invited this address.`,
  });
}
