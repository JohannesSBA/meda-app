import "server-only";
import type { CodePurpose } from "@/lib/auth/codes";
import { CODE_MINUTES } from "@/lib/auth/create-auth";
import { createEmailSender, readEmailProvider } from "@/lib/email/email-provider";
import { DEFAULT_EMAIL_FROM } from "@/lib/email/app-sender";
import type { EmailMessage } from "@/lib/email/send-email";
import { withErrorReporting } from "@/lib/errors";

const COPY: Record<CodePurpose, { subject: string; intro: string }> = {
  "email-verification": {
    subject: "{code} is your Meda confirmation code",
    intro: "Enter this code to confirm your email and finish setting up your Meda account:",
  },
  "forget-password": {
    subject: "{code} is your Meda password reset code",
    intro: "Enter this code with your new password to reset your Meda password:",
  },
};

const EXPIRY_NOTE = `It expires in ${CODE_MINUTES} minutes.`;
const IGNORE_NOTE = "If you didn't ask for this, you can ignore this email.";

/** The email that carries a sign-up or password reset code. Nothing in it comes from a visitor but the address. */
export function buildCodeEmail({ email, code, purpose }: { email: string; code: string; purpose: CodePurpose }): EmailMessage {
  const { subject, intro } = COPY[purpose];
  const paragraphs = [intro, `<strong style="font-size:28px;letter-spacing:4px">${code}</strong>`, EXPIRY_NOTE, IGNORE_NOTE];
  return {
    to: email,
    subject: subject.replace("{code}", code),
    text: [intro, "", code, "", EXPIRY_NOTE, IGNORE_NOTE].join("\n"),
    html: `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#111">${paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join("")}</div>`,
  };
}

/** Emails a code from AUTH_EMAIL_FROM. The report of a failure never holds the code or the address. */
export const emailCode = withErrorReporting(
  ({ purpose }: { email: string; code: string; purpose: CodePurpose }) => ({ operation: "auth.email_code", details: { purpose } }),
  async (code: { email: string; code: string; purpose: CodePurpose }): Promise<void> => {
    const send = createEmailSender(readEmailProvider(), { from: process.env.AUTH_EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM });
    if (!send) throw new Error("Email is turned off, so a code can't be sent");
    await send(buildCodeEmail(code));
  },
);
