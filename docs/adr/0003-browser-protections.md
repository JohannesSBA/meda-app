# ADR 0003: One fixed security policy for every page

- Status: proposed (2026-12-23, MED-48)

## Context

Only account and admin screens told browsers how to protect them. Public pages, where people book, could be put inside
another site's frame, and no page said where scripts may come from.

The strictest Content Security Policy gives each page a fresh code (a nonce) that its scripts must carry. Next.js
documents that this can't be combined with partial prerendering, which Meda uses to stay quick on slow phones.

## Decision

`next.config.ts` sends the same headers with everything, from `lib/security-headers.ts`.

- **Scripts** may come only from Meda. Inline scripts stay allowed, because Next writes them into every page.
- **Pictures** may come from any https address. Where pictures and map tiles live is a setting read when the app runs,
  and these headers are fixed when the image is built.
- **Frames**: no site may frame Meda. Meda frames only OpenStreetMap.
- **Script fingerprints** (Next's experimental `sri`) are left out: they don't cover the inline scripts, so the policy
  would be no stricter.
- **HSTS** is always sent. Browsers ignore it over plain http, so local work is unaffected.
- There was no report-only period, because Meda isn't live. The browser tests do that job.

## Consequences

- The policy blocks scripts, frames and connections to other sites. It doesn't stop a script written into a page by a
  bug, so escaping what people type still matters: React does it, and `dangerouslySetInnerHTML` stays rare.
- If Meda stops using partial prerendering, move to nonces.
