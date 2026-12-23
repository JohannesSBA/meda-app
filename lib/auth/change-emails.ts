import "server-only";
import { appUrl } from "@/lib/app-url";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/server";
import { appEmailSender } from "@/lib/email/app-sender";
import type { EmailMessage } from "@/lib/email/send-email";
import { reportError } from "@/lib/errors";
import { BANK_CHANGE_HOLD_HOURS } from "@/lib/payouts/release";
import { legalPath } from "@/lib/routes";
import { recordAccountEvent } from "@/lib/security-log/service";

/** What changed on someone's account that they must hear about, in case it wasn't them (MED-45). */
export type AccountChange = "password" | "bank-added" | "bank-replaced" | "second-step-on" | "second-step-off";

const COPY: Record<AccountChange, { subject: string; what: string[] }> = {
  password: {
    subject: "Your Meda password was changed",
    what: ["The password of your Meda account was just changed, and your other devices were signed out."],
  },
  "second-step-on": {
    subject: "Signing in to Meda now needs a code",
    what: ["The second step was just turned on for your Meda account. Signing in now needs your password and a code from your app. Your other devices were signed out."],
  },
  "second-step-off": {
    subject: "Signing in to Meda no longer needs a code",
    what: ["The second step was just turned off for your Meda account. Your password alone now signs you in."],
  },
  "bank-added": {
    subject: "A bank account was added to your Meda account",
    what: ["A bank account was just added to your Meda account. Your share of paid events goes there."],
  },
  "bank-replaced": {
    subject: "The bank account on your Meda account was changed",
    what: [
      "The bank account Meda pays you into was just changed.",
      `To keep your money safe, Meda sends nothing to the new account for ${BANK_CHANGE_HOLD_HOURS} hours.`,
    ],
  },
};

/** The email itself. It never holds any part of the bank account, so a leaked inbox gives nothing away. */
export function accountChangeEmail({ to, change, resetLink, contactLink }: { to: string; change: AccountChange; resetLink: string; contactLink: string }): EmailMessage {
  const { subject, what } = COPY[change];
  return {
    to,
    subject,
    text: [
      "Hello,",
      "",
      ...what,
      "",
      "If this was you, there's nothing to do.",
      "",
      `If it wasn't, someone may be using your account. Set a new password now, which signs them out: ${resetLink}`,
      `Then tell us straight away: ${contactLink}`,
      "",
      "Meda",
    ].join("\n"),
  };
}

/** Records a change that is already saved (MED-47) and emails the person about it. A failure is reported, never shown: the change stands. */
export async function tellAboutAccountChange(user: { id?: string; email: string }, change: AccountChange): Promise<void> {
  recordAccountEvent(change, user.id ? { userId: user.id } : { email: user.email });
  const send = appEmailSender();
  if (!send) return;
  try {
    await send(accountChangeEmail({ to: user.email, change, resetLink: appUrl(FORGOT_PASSWORD_PATH), contactLink: appUrl(legalPath("contact")) }));
  } catch (error) {
    await reportError(error, { operation: "auth.account_change_email", userId: user.id, details: { change } });
  }
}
