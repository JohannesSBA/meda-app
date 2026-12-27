import "server-only";

/**
 * The app's only way to send email. Callers depend on `EmailSender`, not on Resend or Mailpit,
 * so the provider can be swapped (or faked in tests) without touching them. Which provider is
 * used is decided in `email-provider.ts`.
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

/** Resend refuses a subject with a line break, which the message of a failed query has. */
const onOneLine = (subject: string) => subject.replace(/\s+/g, " ").trim();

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
        body: JSON.stringify({ from, ...message, subject: onOneLine(message.subject) }),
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

const MAILPIT_SEND_PATH = "/api/v1/send";

type MailpitOptions = {
  /** Mailpit's web UI and API address, e.g. http://localhost:8025. */
  baseUrl: string;
  from: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

type MailpitAddress = { Name?: string; Email: string };

/** Splits `Name <email@x.y>` into Mailpit's address shape; a bare address passes through. */
export function toMailpitAddress(address: string): MailpitAddress {
  const match = /^\s*(.*?)\s*<([^<>]+)>\s*$/.exec(address);
  if (!match) return { Email: address.trim() };
  const name = match[1].replace(/^"(.*)"$/, "$1");
  return name ? { Name: name, Email: match[2].trim() } : { Email: match[2].trim() };
}

/**
 * Sends to a local Mailpit (https://mailpit.axllent.org) through its HTTP send API, so nothing
 * leaves the machine: every email shows up in Mailpit's inbox instead of a real one.
 */
export function createMailpitSender({
  baseUrl,
  from,
  fetchImpl = fetch,
  timeoutMs = SEND_TIMEOUT_MS,
}: MailpitOptions): EmailSender {
  if (!baseUrl) throw new Error("createMailpitSender needs Mailpit's URL");
  if (!from) throw new Error("createMailpitSender needs a from address");
  const endpoint = new URL(MAILPIT_SEND_PATH, baseUrl).toString();

  return async ({ to, subject, text, html }) => {
    const recipients = Array.isArray(to) ? to : [to];
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          From: toMailpitAddress(from),
          To: recipients.map(toMailpitAddress),
          Subject: onOneLine(subject),
          Text: text,
          ...(html ? { HTML: html } : {}),
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (cause) {
      throw new EmailSendError(
        `Mailpit request to ${endpoint} failed (is Mailpit running?): ${
          cause instanceof Error ? cause.message : String(cause)
        }`,
      );
    }

    if (!response.ok) {
      const body = await response.text();
      throw new EmailSendError(`Mailpit answered ${response.status}: ${body}`, response.status);
    }
    const data: unknown = await response.json();
    if (typeof data !== "object" || data === null || !("ID" in data) || typeof data.ID !== "string") {
      throw new EmailSendError("Mailpit answered without a message ID");
    }
    return { id: data.ID };
  };
}
