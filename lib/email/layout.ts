import { appUrl } from "@/lib/app-url";
import { BRAND, EMAIL_COLORS, LOGO_PATH } from "@/lib/email/theme";
import type { EmailMessage } from "@/lib/email/send-email";
import { legalPath } from "@/lib/routes";

/** One piece of an email. Every value is plain text: the layout escapes it for HTML. */
export type EmailBlock =
  | { kind: "text"; text: string }
  /** A code to type in, shown large. */
  | { kind: "code"; code: string }
  /** Short facts, such as when and where. A fact with several values shows one per line. */
  | { kind: "facts"; facts: readonly EmailFact[] }
  /** Someone else's words, set apart so they can't pass for Meda's. */
  | { kind: "quote"; text: string }
  /** Printed output, such as a stack trace, kept as it was. */
  | { kind: "log"; label: string; text: string }
  /** The one thing to do next. */
  | { kind: "button"; label: string; url: string }
  /** A quieter link, below the button. */
  | { kind: "link"; label: string; url: string };

export type EmailFact = { label: string; value: string | readonly string[] };

export type EmailContent = {
  to: string | string[];
  subject: string;
  /** A word or two above the heading, such as "Failed". */
  status?: string;
  heading: string;
  blocks: readonly EmailBlock[];
  /** Why this person got the email, for the footer. */
  reason: string;
  /** Whether the footer says how to reach Meda. Left out of emails to the people who run it. */
  contact?: boolean;
};

/** Builds an email's HTML and plain text from one description, so the two can't say different things. */
export function renderEmail({ to, subject, status, heading, blocks, reason, contact = true }: EmailContent): EmailMessage {
  const contactUrl = contact ? appUrl(legalPath("contact")) : null;
  const footer = contactUrl ? `${reason}\nContact ${BRAND}: ${contactUrl}` : reason;
  return {
    to,
    subject: oneLine(subject),
    text: [status ? `${status}: ${heading}` : heading, ...blocks.map(blockAsText), footer, BRAND].join("\n\n"),
    html: page({ status, heading, body: blocks.map(blockAsHtml).join("\n"), reason, contactUrl }),
  };
}

/** "Hi Abebe," or, when the name isn't known, "Hi there,". */
export function greeting(name: string): EmailBlock {
  return { kind: "text", text: `Hi ${name.trim() || "there"},` };
}

function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Throws on anything but a web address, so a `javascript:` or half-built link never goes out. */
function webAddress(url: string): string {
  if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) throw new Error("An email link must be an http(s) address");
  return url;
}

function valuesOf({ value }: EmailFact): readonly string[] {
  return typeof value === "string" ? [value] : value;
}

function blockAsText(block: EmailBlock): string {
  switch (block.kind) {
    case "text":
      return block.text;
    case "code":
      return block.code;
    case "facts":
      return block.facts
        .map((fact) => {
          const values = valuesOf(fact);
          return values.length === 1 ? `${fact.label}: ${values[0]}` : [`${fact.label}:`, ...values.map((value) => `- ${value}`)].join("\n");
        })
        .join("\n");
    case "quote":
      return block.text.split(/\r?\n/).map((line) => `> ${line}`).join("\n");
    case "log":
      return `${block.label}:\n${block.text}`;
    case "button":
    case "link":
      return `${block.label}: ${webAddress(block.url)}`;
  }
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => ESCAPES[character]);
}

const FONT = "font-family:Figtree,system-ui,-apple-system,'Segoe UI',Roboto,'Noto Sans Ethiopic',Arial,sans-serif";
const { light, dark } = EMAIL_COLORS;
const PARAGRAPH = "margin:0 0 20px;font-size:16px;line-height:1.55;overflow-wrap:anywhere";

/** Text as HTML, with its line breaks kept. */
function lines(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, "<br>");
}

/** Styles are written on each element because many inboxes drop a stylesheet. The classes only serve dark mode. */
function blockAsHtml(block: EmailBlock): string {
  switch (block.kind) {
    case "text":
      return `<p style="${PARAGRAPH}">${lines(block.text)}</p>`;
    case "code":
      return `<p style="margin:0 0 20px;font-size:36px;line-height:1.2;font-weight:700;letter-spacing:6px">${escapeHtml(block.code)}</p>`;
    case "facts":
      return `<table style="width:100%;margin:0 0 24px;border-collapse:collapse;font-size:16px;line-height:1.5">${block.facts.map(factAsRow).join("")}</table>`;
    case "quote":
      return `<blockquote class="rule" style="${PARAGRAPH};padding:2px 0 2px 16px;border-left:4px solid ${light.rule}">${lines(block.text)}</blockquote>`;
    case "log":
      return [
        `<h2 style="margin:0 0 8px;font-size:16px;line-height:1.5;font-weight:700">${escapeHtml(block.label)}</h2>`,
        `<pre class="rule" style="margin:0 0 24px;padding:12px;border:1px solid ${light.rule};border-radius:8px;font-family:ui-monospace,Consolas,monospace;font-size:13px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere">${escapeHtml(block.text)}</pre>`,
      ].join("\n");
    case "button": {
      const url = escapeHtml(webAddress(block.url));
      return [
        `<p style="margin:0 0 12px"><a class="action" href="${url}" style="display:inline-block;padding:14px 24px;border-radius:8px;background:${light.clay};color:${light["on-clay"]};font-size:16px;line-height:1.25;font-weight:700;text-decoration:none">${escapeHtml(block.label)}</a></p>`,
        `<p class="muted" style="margin:0 0 24px;font-size:14px;line-height:1.5;color:${light.muted};overflow-wrap:anywhere;word-break:break-word">Or open this link: <a class="muted" href="${url}" style="color:${light.muted}">${url}</a></p>`,
      ].join("\n");
    }
    case "link":
      return `<p style="${PARAGRAPH}"><a class="ink" href="${escapeHtml(webAddress(block.url))}" style="color:${light.ink}">${escapeHtml(block.label)}</a></p>`;
  }
}

function factAsRow(fact: EmailFact): string {
  const cell = `padding:10px 0;border-top:1px solid ${light.rule};text-align:left;vertical-align:top`;
  return `<tr><th scope="row" class="muted rule" style="${cell};width:96px;padding-right:16px;font-weight:400;color:${light.muted}">${escapeHtml(fact.label)}</th><td class="rule" style="${cell};font-weight:600;overflow-wrap:anywhere">${valuesOf(fact).map(lines).join("<br>")}</td></tr>`;
}

const DARK_STYLE = `@media (prefers-color-scheme: dark) {
.paper { background: ${dark.paper} !important; }
.paper, .ink { color: ${dark.ink} !important; }
.muted { color: ${dark.muted} !important; }
.rule { border-color: ${dark.rule} !important; }
.status { color: ${dark.clay} !important; }
.action { background: ${dark.clay} !important; color: ${dark["on-clay"]} !important; }
}`;

type Page = { status?: string; heading: string; body: string; reason: string; contactUrl: string | null };

function page({ status, heading, body, reason, contactUrl }: Page): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<title>${escapeHtml(heading)}</title>
<style>${DARK_STYLE}</style>
</head>
<body class="paper" style="margin:0;background:${light.paper};color:${light.ink}">
<table role="presentation" class="paper" style="width:100%;border-collapse:collapse;background:${light.paper};color:${light.ink};${FONT}"><tr><td align="center" style="padding:32px 20px">
<table role="presentation" style="width:100%;max-width:560px;border-collapse:collapse;text-align:left"><tr><td>
<p style="margin:0 0 32px;font-size:22px;line-height:40px;font-weight:700"><img src="${escapeHtml(appUrl(LOGO_PATH))}" alt="" width="40" height="40" style="width:40px;height:40px;margin-right:12px;border:0;border-radius:8px;vertical-align:middle">${escapeHtml(BRAND)}</p>
${status ? `<p class="status" style="margin:0 0 8px;font-size:16px;line-height:1.5;font-weight:700;color:${light.clay}">${escapeHtml(status)}</p>\n` : ""}<h1 style="margin:0 0 20px;font-size:28px;line-height:1.2;font-weight:700;overflow-wrap:anywhere">${escapeHtml(heading)}</h1>
${body}
<p class="muted rule" style="margin:32px 0 0;padding-top:20px;border-top:1px solid ${light.rule};font-size:14px;line-height:1.5;color:${light.muted}">${lines(reason)}${contactUrl ? `<br><a class="muted" href="${escapeHtml(contactUrl)}" style="color:${light.muted}">Contact ${escapeHtml(BRAND)}</a>` : ""}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>`;
}
