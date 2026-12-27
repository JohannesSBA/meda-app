import { defineCopies } from "@/lib/i18n/copy";
import type { StepState } from "@/lib/organizations/setup-progress";
import type { SetupStep } from "@/lib/organizations/setup-rules";

/** How far a partner got with setting up, on the admin partner pages (MED-86). */
const en = {
  title: "Setup",
  waiting: "Setup starts once the owner has joined.",
  joined: (day: string) => `Joined ${day}, nothing set up yet`,
  settingUp: (step: string, day: string) => `Setting up since ${day}. Next step: ${step}`,
  setUp: "Set up",
  setUpOn: (day: string) => `Finished setup on ${day}`,
  /** Put the rest off, or skipped it. */
  leftOn: (day: string) => `Left setup on ${day}`,
  missing: (steps: string) => `Still missing: ${steps}`,
  stepsLabel: "Setup steps",
  steps: { welcome: "What they do", pitches: "Pitches", place: "Venue's place", team: "Team", first: "First booking or event" } satisfies Record<SetupStep, string>,
  states: { done: "Done", skipped: "Skipped", open: "Not yet" } satisfies Record<StepState, string>,
};

/** The Amharic is a draft for a native speaker to check. */
export const SETUP_PROGRESS_COPY = defineCopies(en, {
  title: "ዝግጅት",
  waiting: "ባለቤቱ ከተቀላቀለ በኋላ ይጀምራል።",
  joined: (day) => `${day} ተቀላቅሏል፣ እስካሁን ምንም አልተዘጋጀም`,
  settingUp: (step, day) => `ከ${day} ጀምሮ በማዘጋጀት ላይ። ቀጣይ ደረጃ፦ ${step}`,
  setUp: "ተዘጋጅቷል",
  setUpOn: (day) => `${day} ማዘጋጀቱን ጨርሷል`,
  leftOn: (day) => `${day} ማዘጋጀቱን አቁሟል`,
  missing: (steps) => `የሚቀረው፦ ${steps}`,
  stepsLabel: "የማዘጋጃ ደረጃዎች",
  steps: { welcome: "የሚሠሩት", pitches: "ሜዳዎች", place: "የቦታው አድራሻ", team: "ሠራተኞች", first: "የመጀመሪያ ቦታ ማስያዣ ወይም ዝግጅት" },
  states: { done: "ተጠናቋል", skipped: "ታልፏል", open: "ገና" },
});
