import "server-only";
import type { CodePurpose } from "@/lib/auth/codes";
import { buildCodeEmail } from "@/lib/auth/emails";
import { createEmailSender, readEmailProvider } from "@/lib/email/email-provider";
import { DEFAULT_EMAIL_FROM } from "@/lib/email/app-sender";
import { withErrorReporting } from "@/lib/errors";

/** Emails a code from AUTH_EMAIL_FROM. The report of a failure never holds the code or the address. */
export const emailCode = withErrorReporting(
  ({ purpose }: { email: string; code: string; purpose: CodePurpose }) => ({ operation: "auth.email_code", details: { purpose } }),
  async (code: { email: string; code: string; purpose: CodePurpose }): Promise<void> => {
    const send = createEmailSender(readEmailProvider(), { from: process.env.AUTH_EMAIL_FROM?.trim() || DEFAULT_EMAIL_FROM });
    if (!send) throw new Error("Email is turned off, so a code can't be sent");
    await send(buildCodeEmail(code));
  },
);
