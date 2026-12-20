/**
 * The shape of Meda's policy pages (terms, privacy, security, contact, how Meda works). They are
 * plain data so one component renders all of them and tests can check them without React.
 *
 * Keep them true: AGENTS.md (§16) asks every PR that changes what these pages describe to update
 * them in the same PR and move LEGAL_UPDATED.
 */

/** Each page's address under the site root, e.g. `terms` → `/terms`. */
export const LEGAL_SLUGS = ["how-meda-works", "buyer-guarantee", "terms", "privacy", "security", "contact"] as const;
export type LegalSlug = (typeof LEGAL_SLUGS)[number];

/**
 * - `p`: a paragraph.
 * - `list`: a bulleted list.
 * - `pending`: something the owner hasn't decided yet. Shown as a marked note, never as a promise.
 */
export type LegalBlock =
  | { kind: "p"; text: string }
  | { kind: "list"; items: readonly string[] }
  | { kind: "pending"; text: string };

/**
 * Whether what a section describes works in Meda today. `building` means it is decided and being
 * built (an open pull request or issue), so readers aren't told it already works.
 */
export type LegalSectionStatus = "live" | "building";

export type LegalSection = {
  /** The section's anchor (`/terms#refunds`). Unique within its page. */
  id: string;
  heading: string;
  status: LegalSectionStatus;
  blocks: readonly LegalBlock[];
};

export type LegalDocument = {
  slug: LegalSlug;
  title: string;
  /** One or two sentences under the title. */
  summary: string;
  sections: readonly LegalSection[];
};
