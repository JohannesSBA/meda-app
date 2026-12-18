import type { EmailMessage } from "@/lib/email/send-email";

/**
 * The emails Neon Auth asks us to send (sign-up codes, password reset codes, links). Words live
 * here, in one place, like the rest of the account copy.
 */
/** Sender for account emails (AUTH_EMAIL_FROM). Resend's test sender until a domain is verified. */
export const DEFAULT_AUTH_EMAIL_FROM = "Meda <onboarding@resend.dev>";

export type AuthEmailEvent =
  | {
      event_type: "send.otp";
      user: { email: string; name?: string | null };
      event_data: { otp_code: string; otp_type: string; delivery_preference?: string; expires_at?: string };
    }
  | {
      event_type: "send.magic_link";
      user: { email: string; name?: string | null };
      event_data: { link_url: string; link_type: string; expires_at?: string };
    };

const OTP_COPY: Record<string, { subject: string; intro: string }> = {
  "email-verification": {
    subject: "{code} is your Meda confirmation code",
    intro: "Enter this code to confirm your email and finish setting up your Meda account:",
  },
  "forget-password": {
    subject: "{code} is your Meda password reset code",
    intro: "Enter this code with your new password to reset your Meda password:",
  },
  "sign-in": {
    subject: "{code} is your Meda sign-in code",
    intro: "Enter this code to sign in to Meda:",
  },
};

const LINK_COPY: Record<string, { subject: string; intro: string; action: string }> = {
  "email-verification": {
    subject: "Confirm your email for Meda",
    intro: "Open this link to confirm your email and finish setting up your Meda account:",
    action: "Confirm email",
  },
  "forget-password": {
    subject: "Reset your Meda password",
    intro: "Open this link to choose a new Meda password:",
    action: "Reset password",
  },
  "sign-in": {
    subject: "Sign in to Meda",
    intro: "Open this link to sign in to Meda:",
    action: "Sign in",
  },
};

const IGNORE_NOTE = "If you didn't ask for this, you can ignore this email.";

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function minutesLeft(expiresAt: string | undefined, now: Date): string | null {
  if (!expiresAt) return null;
  const minutes = Math.round((Date.parse(expiresAt) - now.getTime()) / 60_000);
  return Number.isFinite(minutes) && minutes > 0 ? `It expires in ${minutes} minute${minutes === 1 ? "" : "s"}.` : null;
}

function layout(paragraphs: string[]): string {
  return `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.5;color:#111">${paragraphs
    .map((p) => `<p>${p}</p>`)
    .join("")}</div>`;
}

/**
 * Builds the email for a Neon Auth event, or null for one we don't deliver by email (an SMS
 * code). Throws on an otp/link type we don't know, so a new one is noticed instead of sent
 * with the wrong words.
 */
export function buildAuthEmail(event: AuthEmailEvent, now: Date = new Date()): EmailMessage | null {
  const to = event.user.email;

  if (event.event_type === "send.otp") {
    const { otp_code: code, otp_type: type, delivery_preference, expires_at } = event.event_data;
    if (delivery_preference === "sms" || type === "phone-number") return null;
    const copy = OTP_COPY[type];
    if (!copy) throw new Error(`No email copy for OTP type "${type}"`);
    const expiry = minutesLeft(expires_at, now);
    return {
      to,
      subject: copy.subject.replace("{code}", code),
      text: [copy.intro, "", code, "", ...(expiry ? [expiry] : []), IGNORE_NOTE].join("\n"),
      html: layout([
        escapeHtml(copy.intro),
        `<strong style="font-size:28px;letter-spacing:4px">${escapeHtml(code)}</strong>`,
        ...(expiry ? [escapeHtml(expiry)] : []),
        escapeHtml(IGNORE_NOTE),
      ]),
    };
  }

  const { link_url: url, link_type: type, expires_at } = event.event_data;
  const copy = LINK_COPY[type];
  if (!copy) throw new Error(`No email copy for link type "${type}"`);
  if (!/^https?:\/\//.test(url)) throw new Error("Auth link is not an http(s) URL");
  const expiry = minutesLeft(expires_at, now);
  return {
    to,
    subject: copy.subject,
    text: [copy.intro, "", url, "", ...(expiry ? [expiry] : []), IGNORE_NOTE].join("\n"),
    html: layout([
      escapeHtml(copy.intro),
      `<a href="${escapeHtml(url)}">${escapeHtml(copy.action)}</a>`,
      ...(expiry ? [escapeHtml(expiry)] : []),
      escapeHtml(IGNORE_NOTE),
    ]),
  };
}

/** Narrows an unknown webhook payload to an email event, or null for any other event. */
export function asAuthEmailEvent(payload: unknown): AuthEmailEvent | null {
  if (typeof payload !== "object" || payload === null) return null;
  const { event_type, user, event_data } = payload as Record<string, unknown>;
  if (event_type !== "send.otp" && event_type !== "send.magic_link") return null;
  const email = (user as { email?: unknown } | undefined)?.email;
  if (typeof email !== "string" || typeof event_data !== "object" || event_data === null) {
    throw new Error(`${event_type} payload has no user email or event data`);
  }
  const data = event_data as Record<string, unknown>;
  if (event_type === "send.otp" && (typeof data.otp_code !== "string" || typeof data.otp_type !== "string")) {
    throw new Error("send.otp payload has no code or type");
  }
  if (event_type === "send.magic_link" && (typeof data.link_url !== "string" || typeof data.link_type !== "string")) {
    throw new Error("send.magic_link payload has no link or type");
  }
  return payload as AuthEmailEvent;
}
