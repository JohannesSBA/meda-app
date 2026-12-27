import { render } from "@testing-library/react";
import { expect, it } from "vitest";
import { SetupStatus } from "@/app/(app)/admin/partners/_components/setup-status";
import type { Setup } from "@/lib/organizations/setup-rules";

const JOINED = new Date("2026-12-20T09:00:00Z");
const NEW: Setup = { isStarted: false, offers: null, done: [], skipped: [], closedAt: null, listHiddenAt: null };

it.each<[Partial<Setup>, RegExp]>([
  [{}, /^Joined .*Dec 20, 2026, nothing set up yet$/],
  [{ isStarted: true, offers: "both", done: ["welcome"] }, /^Setting up since .*Dec 20, 2026\. Next step: Pitches$/],
  [{ isStarted: true, offers: "events", done: ["welcome", "place"], closedAt: new Date("2026-12-22T22:00:00Z") }, /^Left setup on .*Dec 23, 2026\. Still missing: Team, First booking or event$/],
  [{ isStarted: true, offers: "events", done: ["welcome", "place", "team", "first"], closedAt: new Date("2026-12-22T09:00:00Z") }, /^Finished setup on .*Dec 22, 2026$/],
  [{ done: ["place", "first"] }, /^Set up$/],
  [{ done: ["pitches"] }, /^Still missing: Venue's place$/],
])("tells an admin where a partner is, for %o (MED-86)", (values, words) => {
  const { container } = render(<SetupStatus setup={{ ...NEW, ...values }} joinedAt={JOINED} locale="en" />);
  expect(container.textContent).toMatch(words);
});
