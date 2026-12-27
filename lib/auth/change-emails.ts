import "server-only";
import { appUrl } from "@/lib/app-url";
import { accountChangeEmail, type AccountChange } from "@/lib/auth/emails";
import { FORGOT_PASSWORD_PATH } from "@/lib/auth/server";
import { appEmailSender } from "@/lib/email/app-sender";
import { reportError } from "@/lib/errors";
import { legalPath } from "@/lib/routes";
import { recordAccountEvent } from "@/lib/security-log/service";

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
