import "server-only";
import { asAuthEmailEvent, buildAuthEmail } from "@/lib/auth/auth-emails";
import { WebhookVerificationError } from "@/lib/auth/webhook-signature";
import type { EmailSender } from "@/lib/email/send-email";
import type { Logger } from "@/lib/errors/logger";

type Deps = {
  verify: (rawBody: string, headers: Headers) => Promise<unknown>;
  /** Undefined when email is turned off; then the event fails so Neon's request shows it. */
  send: EmailSender | undefined;
  logger: Logger;
  now?: () => Date;
};

/** Event ids already delivered, so a retry after a lost response doesn't send a second email. */
const MAX_REMEMBERED_EVENTS = 500;

/**
 * Handles Neon Auth webhooks. `send.otp` and `send.magic_link` are emailed through our own
 * provider (Mailpit locally, Resend in production); other events are acknowledged and ignored.
 * A failed send throws, so the route answers 5xx and Neon retries (up to 3 attempts).
 */
export function createAuthWebhookHandler({ verify, send, logger, now = () => new Date() }: Deps) {
  const delivered = new Set<string>();

  return async function handle(request: Request): Promise<Response> {
    const rawBody = await request.text();
    let payload: unknown;
    try {
      payload = await verify(rawBody, request.headers);
    } catch (error) {
      if (!(error instanceof WebhookVerificationError)) throw error;
      logger.warn("auth_webhook.rejected", { reason: error.message });
      return Response.json({ error: "invalid signature" }, { status: 401 });
    }

    const eventId = (payload as { event_id?: unknown }).event_id;
    const event = asAuthEmailEvent(payload);
    if (!event) {
      logger.info("auth_webhook.ignored", { eventId, eventType: (payload as { event_type?: unknown }).event_type });
      return Response.json({ ok: true });
    }
    if (typeof eventId === "string" && delivered.has(eventId)) {
      return Response.json({ ok: true, duplicate: true });
    }

    const email = buildAuthEmail(event, now());
    if (!email) {
      logger.warn("auth_webhook.not_emailed", { eventId, eventType: event.event_type, reason: "SMS delivery" });
      return Response.json({ ok: true });
    }
    if (!send) throw new Error("Email is turned off, so a Neon Auth email can't be delivered");

    const { id } = await send(email);
    if (typeof eventId === "string") {
      delivered.add(eventId);
      if (delivered.size > MAX_REMEMBERED_EVENTS) delivered.delete(delivered.values().next().value as string);
    }
    // The code itself is never logged.
    logger.info("auth_webhook.emailed", { eventId, eventType: event.event_type, kind: kindOf(event), messageId: id });
    return Response.json({ ok: true });
  };
}

function kindOf(event: NonNullable<ReturnType<typeof asAuthEmailEvent>>): string {
  return event.event_type === "send.otp" ? event.event_data.otp_type : event.event_data.link_type;
}
