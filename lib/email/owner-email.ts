import { appUrl } from "@/lib/app-url";
import { renderEmail, type EmailFact } from "@/lib/email/layout";
import type { EmailMessage } from "@/lib/email/send-email";
import { BRAND } from "@/lib/email/theme";

/** Something the owner should hear about: an error, a build, an admin's action, a safety notice. */
export type OwnerNotice = {
  status: keyof typeof STATUS_WORDS;
  subject: string;
  /** Shown at the top of the email; the subject when left out. */
  heading?: string;
  text: string;
  facts?: readonly EmailFact[];
  /** Output kept as it was printed, such as a stack trace. */
  logs?: readonly { label: string; text: string }[];
  /** The admin screen where something can be done about it. */
  action?: { label: string; path: string };
};

const STATUS_WORDS = { failed: "Failed", look: "Needs a look", info: "For your information" } as const;

/**
 * The email for a notice. These carry error alerts, so a fault in the layout must not stop them:
 * the same words then go out as plain text, with the fault named at the end.
 */
export function ownerEmail({ to, environment, notice }: { to: string[]; environment: string; notice: OwnerNotice }): EmailMessage {
  const subject = `[${BRAND} ${environment}] ${notice.subject}`;
  const { status, text, facts = [], logs = [], action } = notice;
  try {
    return renderEmail({
      to,
      subject,
      status: STATUS_WORDS[status],
      heading: notice.heading ?? notice.subject,
      blocks: [
        { kind: "text", text },
        ...(facts.length > 0 ? [{ kind: "facts", facts } as const] : []),
        ...(action ? [{ kind: "button", label: action.label, url: appUrl(action.path) } as const] : []),
        ...logs.map((log) => ({ kind: "log", ...log }) as const),
      ],
      reason: `${BRAND} sends these to the people who run it (ERROR_ALERT_EMAIL_TO).`,
      contact: false,
    });
  } catch (error) {
    const plain = [
      text,
      facts.map(({ label, value }) => `${label}: ${typeof value === "string" ? value : value.join(", ")}`).join("\n"),
      ...logs.map((log) => `${log.label}:\n${log.text}`),
      `This email is plain because its layout failed: ${error instanceof Error ? error.message : String(error)}`,
    ];
    return { to, subject, text: plain.filter(Boolean).join("\n\n") };
  }
}
