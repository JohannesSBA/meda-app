import { CODE_MINUTES, type CodePurpose } from "@/lib/auth/codes";
import { renderEmail } from "@/lib/email/layout";
import type { EmailMessage } from "@/lib/email/send-email";
import { BRAND } from "@/lib/email/theme";
import { BANK_CHANGE_HOLD_HOURS } from "@/lib/payouts/release";

const CODE_COPY: Record<CodePurpose, { subject: string; heading: string; intro: string; reason: string }> = {
  "email-verification": {
    subject: `{code} is your ${BRAND} confirmation code`,
    heading: "Confirm your email",
    intro: `Enter this code to confirm your email and finish setting up your ${BRAND} account:`,
    reason: `You got this email because someone signed up for ${BRAND} with this address.`,
  },
  "forget-password": {
    subject: `{code} is your ${BRAND} password reset code`,
    heading: "Reset your password",
    intro: `Enter this code with your new password to reset your ${BRAND} password:`,
    reason: `You got this email because someone asked to reset the password of the ${BRAND} account with this address.`,
  },
};

/** The email that carries a sign-up or password reset code. Nothing in it comes from a visitor but the address. */
export function buildCodeEmail({ email, code, purpose }: { email: string; code: string; purpose: CodePurpose }): EmailMessage {
  const { subject, heading, intro, reason } = CODE_COPY[purpose];
  return renderEmail({
    to: email,
    subject: subject.replace("{code}", code),
    heading,
    blocks: [
      { kind: "text", text: intro },
      { kind: "code", code },
      { kind: "text", text: `It expires in ${CODE_MINUTES} minutes. If you didn't ask for this, you can ignore this email.` },
    ],
    reason,
  });
}

/** What changed on someone's account that they must hear about, in case it wasn't them (MED-45). */
export type AccountChange = "password" | "bank-added" | "bank-replaced" | "second-step-on" | "second-step-off";

const CHANGE_COPY: Record<AccountChange, { subject: string; what: string[] }> = {
  password: {
    subject: `Your ${BRAND} password was changed`,
    what: [`The password of your ${BRAND} account was just changed, and your other devices were signed out.`],
  },
  "second-step-on": {
    subject: `Signing in to ${BRAND} now needs a code`,
    what: [`The second step was just turned on for your ${BRAND} account. Signing in now needs your password and a code from your app. Your other devices were signed out.`],
  },
  "second-step-off": {
    subject: `Signing in to ${BRAND} no longer needs a code`,
    what: [`The second step was just turned off for your ${BRAND} account. Your password alone now signs you in.`],
  },
  "bank-added": {
    subject: `A bank account was added to your ${BRAND} account`,
    what: [`A bank account was just added to your ${BRAND} account. Your share of paid events goes there.`],
  },
  "bank-replaced": {
    subject: `The bank account on your ${BRAND} account was changed`,
    what: [
      `The bank account ${BRAND} pays you into was just changed.`,
      `To keep your money safe, ${BRAND} sends nothing to the new account for ${BANK_CHANGE_HOLD_HOURS} hours.`,
    ],
  },
};

/** The email itself. It never holds any part of the bank account, so a leaked inbox gives nothing away. */
export function accountChangeEmail({ to, change, resetLink, contactLink }: { to: string; change: AccountChange; resetLink: string; contactLink: string }): EmailMessage {
  const { subject, what } = CHANGE_COPY[change];
  return renderEmail({
    to,
    subject,
    heading: subject,
    blocks: [
      ...what.map((text) => ({ kind: "text", text }) as const),
      { kind: "text", text: "If this was you, there's nothing to do." },
      { kind: "text", text: "If it wasn't, someone may be using your account. Set a new password now, which signs them out. Then tell us straight away." },
      { kind: "button", label: "Set a new password", url: resetLink },
      { kind: "link", label: `Tell ${BRAND} it wasn't you`, url: contactLink },
    ],
    reason: `You got this email because it's about the safety of your ${BRAND} account.`,
  });
}
