import { DEFAULT_AUTH_EMAIL_FROM } from "@/lib/auth/auth-emails";
import { createAuthWebhookHandler } from "@/lib/auth/auth-webhook";
import { readAuthConfig } from "@/lib/auth/config";
import { createWebhookVerifier } from "@/lib/auth/webhook-signature";
import { createEmailSender, readEmailProvider } from "@/lib/email/email-provider";
import { logger, withErrorReporting } from "@/lib/errors";

let handler: ReturnType<typeof createAuthWebhookHandler> | undefined;

/** Built on first request so env vars are read at runtime, not at build time. */
function getHandler() {
  if (handler) return handler;
  const { baseUrl } = readAuthConfig(process.env);
  handler = createAuthWebhookHandler({
    verify: createWebhookVerifier({ jwksUrl: `${baseUrl.replace(/\/$/, "")}/.well-known/jwks.json` }),
    send: createEmailSender(readEmailProvider(), {
      from: process.env.AUTH_EMAIL_FROM?.trim() || DEFAULT_AUTH_EMAIL_FROM,
    }),
    logger,
  });
  return handler;
}

/**
 * Neon Auth calls this for every sign-up code, password reset code and auth link, instead of
 * sending its own email (see the webhook settings on the Neon branch). We email them through
 * lib/email: Mailpit locally, Resend in production.
 */
export const POST = withErrorReporting({ operation: "auth.webhook" }, (request: Request) => getHandler()(request));
