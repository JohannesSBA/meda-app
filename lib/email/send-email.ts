import "server-only";

/**
 * The app's only way to send email. Callers depend on `EmailSender`, not on Resend, so the
 * provider can be swapped (or faked in tests) without touching them.
 */
export type EmailMessage = {
  to: string | string[];
  subject: string;
  text: string;
  html?: string;
};

export type EmailSender = (message: EmailMessage) => Promise<{ id: string }>;

export class EmailSendError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "EmailSendError";
  }
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;

type ResendOptions = {
  apiKey: string;
  from: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/** Sends through Resend's HTTP API (https://resend.com/docs/api-reference/emails/send-email). */
export function createResendSender({
  apiKey,
  from,
  fetchImpl = fetch,
  timeoutMs = SEND_TIMEOUT_MS,
}: ResendOptions): EmailSender {
  if (!apiKey) throw new Error("createResendSender needs an API key");
  if (!from) throw new Error("createResendSender needs a from address");

  return async (message) => {
    let response: Response;
    try {
      response = await fetchImpl(RESEND_ENDPOINT, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ from, ...message }),
        // A slow provider must not hold up the request that is reporting the error.
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      throw new EmailSendError(
        `Resend request failed: ${cause instanceof Error ? cause.message : String(cause)}`,
      );
    }

    if (!response.ok) {
      const body = await response.text();
      throw new EmailSendError(`Resend answered ${response.status}: ${body}`, response.status);
    }
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null || !("id" in data) || typeof data.id !== "string") {
      throw new EmailSendError("Resend answered without an email id");
    }
    return { id: data.id };
  };
}
