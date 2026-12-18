import "server-only";
import { DEFAULT_AUTH_EMAIL_FROM } from "@/lib/auth/auth-emails";
import { createEmailSender, readEmailProvider } from "@/lib/email/email-provider";
import type { EmailSender } from "@/lib/email/send-email";

/**
 * The sender for emails about people's bookings and payments, or undefined when email is off.
 * From APP_EMAIL_FROM, then AUTH_EMAIL_FROM, then Meda's default.
 */
export function appEmailSender(env: Record<string, string | undefined> = process.env): EmailSender | undefined {
  return createEmailSender(readEmailProvider(env), {
    from: env.APP_EMAIL_FROM?.trim() || env.AUTH_EMAIL_FROM?.trim() || DEFAULT_AUTH_EMAIL_FROM,
  });
}
