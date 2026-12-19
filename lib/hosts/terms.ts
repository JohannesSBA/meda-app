/**
 * The host terms (issue #87) that a host accepts before their first paid event. Pure: no database.
 *
 * The terms' text lives on the Terms page (`lib/legal/terms.ts`, section `host-terms`). Change
 * HOST_TERMS_VERSION whenever that text changes what hosts agree to: every host is then asked to
 * accept again before they can put another paid event on sale.
 */
export const HOST_TERMS_VERSION = "2026-12-19";

/** The Terms page anchor hosts are sent to. */
export const HOST_TERMS_ANCHOR = "host-terms";

/** Whether the version a host accepted is the current one. */
export function hasAcceptedHostTerms(acceptedVersion: string | null | undefined): boolean {
  return acceptedVersion === HOST_TERMS_VERSION;
}
