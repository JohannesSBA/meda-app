import { appEmailSender } from "@/lib/email/app-sender";
import { readEmailProvider } from "@/lib/email/email-provider";
import { emailSamples } from "@/lib/email/samples";

/**
 * Sends every sample to Mailpit and says how many went out and where to look. Refuses any other
 * provider, so made-up emails can't reach a real inbox.
 */
export async function sendSamples(env: Record<string, string | undefined> = process.env): Promise<{ count: number; inbox: string }> {
  const provider = readEmailProvider(env);
  const send = appEmailSender(env);
  if (provider.kind !== "mailpit" || !send) throw new Error("The preview only sends to Mailpit; leave EMAIL_PROVIDER empty with APP_ENV=local");
  const messages = Object.values(emailSamples()).flatMap((versions) => Object.values(versions));
  for (const message of messages) await send(message);
  return { count: messages.length, inbox: provider.url };
}
