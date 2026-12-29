import { createServer, type Server } from "node:http";
import { expect, type Page } from "@playwright/test";

/**
 * A stand-in for Mailpit, so the tests can read the emails the app sends (AGENTS.md §14: vendors
 * are faked, never called from tests). The app reaches it through MAILPIT_URL. It keeps every
 * email in memory until the run ends, and never passes one on.
 */
export const FAKE_MAILBOX_PORT = Number(process.env.E2E_MAILBOX_PORT ?? 3198);
export const FAKE_MAILBOX_URL = `http://localhost:${FAKE_MAILBOX_PORT}`;

type Email = { subject: string; text: string; html: string };

export function startFakeMailbox(): Promise<Server> {
  const inboxes = new Map<string, Email[]>();
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", FAKE_MAILBOX_URL);
    const json = (status: number, body: unknown) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(body));
    };

    if (request.method === "POST" && url.pathname === "/api/v1/send") {
      let raw = "";
      request.setEncoding("utf8");
      request.on("data", (chunk) => (raw += chunk));
      request.on("end", () => {
        const { To, Subject, Text, HTML = "" } = JSON.parse(raw) as { To: { Email: string }[]; Subject: string; Text: string; HTML?: string };
        for (const { Email: address } of To) inboxes.set(address, [...(inboxes.get(address) ?? []), { subject: Subject, text: Text, html: HTML }]);
        json(200, { ID: `e2e-${Date.now()}` });
      });
      return;
    }
    // Only the tests call this one: the emails to one address, oldest first.
    if (request.method === "GET" && url.pathname === "/inbox") return json(200, inboxes.get(url.searchParams.get("to") ?? "") ?? []);
    json(404, { error: "Not found" });
  });
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(FAKE_MAILBOX_PORT, () => resolve(server));
  });
}

/** Waits for an email to this address whose subject matches, and returns the newest one. */
async function findEmail(to: string, subject: RegExp): Promise<Email> {
  let found: Email | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(`${FAKE_MAILBOX_URL}/inbox?to=${encodeURIComponent(to)}`);
        const inbox = (await response.json()) as Email[];
        found = inbox.findLast((email) => subject.test(email.subject));
        return found !== undefined;
      },
      { message: `an email to ${to} with a subject like ${subject}` },
    )
    .toBe(true);
  if (!found) throw new Error(`No email to ${to} with a subject like ${subject}`);
  return found;
}

/** The plain text of the newest email to this address whose subject matches. */
export async function readEmail(to: string, subject: RegExp): Promise<string> {
  return (await findEmail(to, subject)).text;
}

/** Shows the newest email to this address whose subject matches in the page, as an inbox would. */
export async function openEmail(page: Page, to: string, subject: RegExp): Promise<void> {
  await page.setContent((await findEmail(to, subject)).html);
}
