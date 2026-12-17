# AGENTS.md

Standards for anyone (human or AI agent) changing this repo. Read this before writing code.
Items marked **[GUESS]** are proposals that have not been confirmed yet.

## 1. What this project is

- **Meda** is an event platform for people in Ethiopia. Anyone can create an event; others can browse events (as a paginated list, on a map, and more), book a reservation, and buy tickets paid through **Chapa**.
- Sports, mainly football (soccer), is the first focus, but the code should stay general: an event is an event, and sport-specific fields hang off it instead of being baked into the core model.
- Stack: Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict), Tailwind CSS 4, ESLint 10.
- `next.config.ts` turns on `cacheComponents` and `partialPrefetching`. These change how data fetching and caching work, so read the matching guide in `node_modules/next/dist/docs/` before touching data loading.

## 2. Commands

| Task | Command |
| --- | --- |
| Install | `npm ci` |
| Dev server | `npm run dev` |
| Lint | `npm run lint` |
| Build (also type-checks) | `npm run build` |

- Use **npm** only. Do not add a `yarn.lock` or `pnpm-lock.yaml`.
- Node 22 (matches CI). [GUESS: pin it with an `.nvmrc` / `engines` field.]

## 3. Definition of done

A change is done when:

1. `npm run lint` passes with zero errors **and zero warnings**. [GUESS on warnings]
2. `npm run build` passes (CI runs both on every PR).
3. The change was checked in the running app if it touches UI.
4. No `// @ts-ignore`, `eslint-disable`, or `any` was added to get there, unless the line has a comment saying why.

## 4. Project structure [GUESS]

```
app/            routes only: page.tsx, layout.tsx, loading.tsx, error.tsx, route.ts
  (group)/      route groups for sections that share a layout
  _components/  components used by one route only (private folder)
components/     shared UI components
  ui/           small primitives (Button, Input, Card)
lib/            server and shared logic, data access, utilities
types/          shared types that don't belong to one module
public/         static assets
```

- Import with the `@/` alias (`@/components/...`), not long relative paths like `../../../`.
- Keep `app/` thin: pages fetch data and compose components; logic lives in `lib/`.

## 5. TypeScript

- `strict` stays on. No `any`; use `unknown` and narrow it.
- Prefer `type` over `interface` unless you need declaration merging. [GUESS]
- Export types that cross a module boundary; keep local ones local.
- Validate all external input (form data, search params, API bodies, env vars) at the boundary. [GUESS: with Zod]
- Use Next's generated route types (`PageProps<'/route'>`, `LayoutProps<'/'>`) for page and layout props.

## 6. React and Next.js

- **Server Components by default.** Add `"use client"` only when a component needs state, effects, browser APIs or event handlers, and push it as far down the tree as possible.
- Fetch data in Server Components or in `lib/` functions they call. No client-side fetching for initial page data.
- Mutations go through **Server Actions** (or `route.ts` handlers for external callers). Re-validate auth and input inside every action.
- With `cacheComponents` on, wrap dynamic parts in `<Suspense>` and use `"use cache"` deliberately; read the caching guide first.
- Give every route segment that loads data a `loading.tsx` or a `<Suspense>` fallback, and an `error.tsx` where failure is possible.
- Use `next/image` for images, `next/link` for internal links, `next/font` for fonts.
- Set `metadata` (or `generateMetadata`) on every page.
- One component per file; the file name matches the component. [GUESS]

## 7. Styling

- Tailwind utility classes only. No CSS modules, styled-components or inline `style` unless a value is truly dynamic.
- Design tokens (colors, fonts, spacing) live in `app/globals.css` under `@theme`. Don't hard-code hex values in components.
- Build mobile first; support dark mode. [GUESS]
- Merge conditional classes with a helper (`cn()` in `lib/utils.ts`). [GUESS: clsx + tailwind-merge]

## 8. Frontend design: use the design-taste-frontend skill

All frontend work (new pages, components, layouts, redesigns, visual fixes) **must** go through the `design-taste-frontend` skill in `.agents/skills/design-taste-frontend/`. Load it and follow it before writing UI code, not after.

- Read `.agents/skills/design-taste-frontend/SKILL.md` first, then the reference guides it names.
- Pick the skill's `kind` by surface: `site` for public marketing pages, `dashboard` for in-app screens (event lists, map, booking, organizer tools). Most of Meda is `dashboard`. [GUESS]
- Run the skill's checks (`scripts/look.mjs`) on the changed screens, at phone and desktop sizes, and fix what they flag before calling the work done.
- The skill is vendored from `Leonxlnx/taste-skill` and pinned in `skills-lock.json`. Don't edit files inside `.agents/skills/`; update the skill with the skills CLI instead so the lock hash stays right. The folder is excluded from ESLint (`eslint.config.mjs`), so CI doesn't lint it.
- Where the skill's output and this file disagree, the skill decides the look (layout, type, color, spacing, motion) and this file decides the code (Tailwind classes, Server/Client Components, folder layout). Turn the skill's colors, fonts and spacing into tokens in `app/globals.css` (`@theme`) rather than copying its standalone CSS files into the app. [GUESS: confirm this split]

## 9. Naming [GUESS]

- Files and folders: `kebab-case` (`user-menu.tsx`). Components: `PascalCase` (`UserMenu`).
- Functions and variables: `camelCase`. Constants: `UPPER_SNAKE_CASE`.
- Hooks start with `use`; Server Actions end with `Action` (`createPostAction`).
- Boolean names read as questions: `isOpen`, `hasAccess`.

## 10. Domain rules

- **Payments (Chapa)**: all Chapa calls happen on the server; the secret key never reaches the client. A ticket or reservation counts as paid only after the server verifies the transaction with Chapa (verify endpoint or a signed webhook), never because the browser came back to a success URL. Every payment has a unique `tx_ref` stored before checkout starts, and handling the same webhook twice must be safe (idempotent).
- **Money**: amounts are in ETB. [GUESS: store them as integer cents (santim) and format only for display.]
- **Capacity**: booking a reservation or ticket must check and take a seat in one database transaction so two people can't get the last spot.
- **Time**: store times in UTC; show them in `Africa/Addis_Ababa` (EAT, UTC+3) unless the user picks another zone. [GUESS: Gregorian calendar only for now.]
- **Lists and maps**: event lists are paginated on the server (never load all events to the client). Map views only ask for events inside the visible area.
- **Language**: [GUESS: English first, with all user-facing text kept ready for Amharic later, so no hard-coded strings scattered in components.]
- **Phones**: assume mobile devices and slow connections. Keep client JavaScript small and pages usable on 3G.

## 11. Accessibility

- Use semantic HTML (`button` for actions, `a`/`Link` for navigation).
- Every input has a label; every meaningful image has `alt` text.
- Everything works with the keyboard and has a visible focus style.

## 12. Security and secrets

- Never commit `.env*` files or secrets. Document new env vars in `.env.example`. [GUESS]
- Only `NEXT_PUBLIC_` variables may reach the browser; never put a secret in one.
- Server-only modules import `server-only` so they can't be bundled into client code.

## 13. Dependencies

- Ask before adding a dependency. Prefer the platform, React or Next built-ins first.
- Pin exact versions for `next`, `react` and Tailwind (as now); don't upgrade them in a feature PR.

## 14. Testing [GUESS: no tests exist yet]

- Unit tests with Vitest next to the file (`foo.test.ts`); end-to-end tests with Playwright in `e2e/`.
- New logic in `lib/` gets unit tests; new user flows get at least one e2e test.

## 15. Git and pull requests

- Branch from `main`; never push to `main` directly.
- **Every branch is named `johannes/eng-XXXX/<short-kebab-description>`**, e.g. `johannes/eng-0001/add-new-skills-for-the-frontend`.
  - `XXXX` is a 4-digit, zero-padded ticket number that goes up by one for each new piece of work (`eng-0001`, `eng-0002`, ...). Never reuse a number.
  - To find the next number, list the existing ones (`git fetch --all && git branch -a | grep -o 'eng-[0-9]\{4\}' | sort -u | tail -1`) and add one.
  - One branch per ticket number; follow-up work on the same ticket stays on that branch.
- **Every PR title starts with its ticket number**: `ENG-XXXX: <what it does>`, e.g. `ENG-0001: Add frontend design skills`. [GUESS on the title format]
- Commit messages follow Conventional Commits: `feat:`, `fix:`, `chore:`, `refactor:`, `docs:`. [GUESS]
- Keep PRs small and focused on one change.
- **Every PR description uses exactly these sections**, in this order (the template is `.github/pull_request_template.md`):
  - `### Problem`: what is wrong or missing today, and why it matters.
  - `### Goal`: what should be true once this PR is merged.
  - `### Changes`: what was changed, grouped by area, as a short list.
  - `### Testing`: how it was checked (commands run, screens checked, sizes) and the results.
  - `### Additional Notes`: follow-ups, risks, open questions, screenshots. Write "None" if there are none.
- CI must be green before merge.

## 16. Rules for AI agents

- Read the relevant Next.js guide (see the block below) before writing Next.js code; this version differs from training data.
- For any frontend change, load the `design-taste-frontend` skill first (see §8).
- Don't change config files (`next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, CI) unless the task asks for it.
- Don't delete or rewrite code unrelated to the task.
- Ask before adding dependencies, changing the folder structure, or anything that can't be undone.
- Leave the Next.js-managed blocks below as they are; `next dev` rewrites them.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
