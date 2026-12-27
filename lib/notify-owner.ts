import "server-only";
import { ownerEmail, type OwnerNotice } from "@/lib/email/owner-email";
import { readAlertConfig } from "@/lib/errors/alert-config";
import { createEmailSender, readEmailProvider } from "@/lib/email/email-provider";
import type { Logger } from "@/lib/errors/logger";

type Env = Record<string, string | undefined>;

export type NotifyResult = "sent" | "disabled" | "failed";

type NotifyOptions = {
  env?: Env;
  logger: Logger;
  fetchImpl?: typeof fetch;
};

/**
 * Emails an ops notice (app started, build finished) to the same people and through the same
 * provider as error alerts: Mailpit locally, Resend in production. Never throws: a notice that can't
 * be sent is logged and the caller carries on.
 */
export async function notifyOwner(
  notice: OwnerNotice,
  { env = process.env, logger, fetchImpl }: NotifyOptions,
): Promise<NotifyResult> {
  try {
    const config = readAlertConfig(env);
    const provider = readEmailProvider(env);
    const send = createEmailSender(provider, { from: config.from, fetchImpl });
    if (!send) {
      logger.warn("notify.email_disabled", { subject: notice.subject, reason: provider.kind === "disabled" ? provider.reason : "" });
      return "disabled";
    }
    await send(ownerEmail({ to: config.to, environment: config.environment, notice }));
    return "sent";
  } catch (error) {
    logger.warn("notify.email_failed", {
      subject: notice.subject,
      error: error instanceof Error ? error.message : String(error),
    });
    return "failed";
  }
}
