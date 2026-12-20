import { BUYER_GUARANTEE } from "@/lib/legal/buyer-guarantee";
import { CONTACT } from "@/lib/legal/contact";
import { HOW_MEDA_WORKS } from "@/lib/legal/how-meda-works";
import { PRIVACY } from "@/lib/legal/privacy";
import { SECURITY } from "@/lib/legal/security";
import { TERMS } from "@/lib/legal/terms";
import type { LegalDocument, LegalSlug } from "@/lib/legal/types";

/**
 * When any policy page last changed (YYYY-MM-DD). Move it in every PR that edits a page in
 * lib/legal/, so readers can see the pages are current. One date for all of them: they describe
 * the same features and usually change together.
 */
export const LEGAL_UPDATED = "2026-12-19";

/** Every policy page, in the order the footer lists them. */
export const LEGAL_DOCUMENTS: Readonly<Record<LegalSlug, LegalDocument>> = {
  "how-meda-works": HOW_MEDA_WORKS,
  "buyer-guarantee": BUYER_GUARANTEE,
  terms: TERMS,
  privacy: PRIVACY,
  security: SECURITY,
  contact: CONTACT,
};

/**
 * Labels that sit inside the pages' English text, so they stay English with it (see
 * lib/legal-copy.ts for the words around the pages, which are translated).
 */
export const LEGAL_BODY_LABELS = {
  building: "Being built. Not live yet.",
  pending: "Not decided yet",
  noContactEmail: "Meda's contact address isn't set up yet. It will appear here before launch.",
} as const;

/** A simple shape check, enough to refuse a typo in the setting without pretending to validate mail. */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The public address people write to (`MEDA_CONTACT_EMAIL`), or null while none is set, so the
 * contact page can say so instead of showing a made-up address. A malformed value throws: a typo
 * would otherwise send people's refund questions nowhere.
 */
export function readContactEmail(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const value = env.MEDA_CONTACT_EMAIL?.trim();
  if (!value) return null;
  if (!EMAIL_PATTERN.test(value)) throw new Error(`MEDA_CONTACT_EMAIL is not an email address: ${value}`);
  return value;
}
