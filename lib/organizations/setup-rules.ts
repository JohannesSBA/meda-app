/**
 * Setting up a new partner (MED-76): which steps its owner gets, and which one is next. Pure, and
 * imports nothing, because lib/routes.ts and so next.config.ts load it.
 */

/** What a partner does with its venue. It decides which steps fit. */
export const PARTNER_OFFERS = ["pitches", "events", "both"] as const;
export type PartnerOffer = (typeof PARTNER_OFFERS)[number];

/** In the order the owner goes through them. Each is also the end of its address. */
export const SETUP_STEPS = ["welcome", "pitches", "place", "team", "first"] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];

export type Setup = {
  /** Whether the owner answered, skipped or put off anything yet. */
  isStarted: boolean;
  offers: PartnerOffer | null;
  /** Steps the partner's own data shows as done, whoever did them and wherever. */
  done: readonly SetupStep[];
  skipped: readonly SetupStep[];
  closedAt: Date | null;
  /** When the owner hid the list of what's left (MED-81). */
  listHiddenAt: Date | null;
};

export function isSetupStep(value: string): value is SetupStep {
  return (SETUP_STEPS as readonly string[]).includes(value);
}

export function isPartnerOffer(value: unknown): value is PartnerOffer {
  return (PARTNER_OFFERS as readonly unknown[]).includes(value);
}

/** The steps for a partner that does this. All of them until it said. */
export function stepsFor(offers: PartnerOffer | null): readonly SetupStep[] {
  return offers === "events" ? SETUP_STEPS.filter((step) => step !== "pitches") : SETUP_STEPS;
}

/** Whether the partner rents out pitches. One that never said, and has events but no pitch, doesn't. */
export function rentsPitches({ offers, done }: Pick<Setup, "offers" | "done">): boolean {
  return offers === null ? done.includes("pitches") || !done.includes("first") : offers !== "events";
}

/** What keeps a pitch from being booked. Where the partner's latest event was stands in for a place nobody saved: `findVenuePlace`. */
export function missingForBooking(done: Setup["done"]): ("pitches" | "place")[] {
  const isMissing = { pitches: !done.includes("pitches"), place: !done.includes("place") && !done.includes("first") };
  return (["pitches", "place"] as const).filter((step) => isMissing[step]);
}

/** The first step neither done nor skipped: where the owner goes on. Null when nothing is left. */
export function openStep({ offers, done, skipped }: Pick<Setup, "offers" | "done" | "skipped">): SetupStep | null {
  return stepsFor(offers).find((step) => !done.includes(step) && !skipped.includes(step)) ?? null;
}

/** The step before or after this one, or null at either end. */
export function stepBeside(step: SetupStep, offers: PartnerOffer | null, by: 1 | -1): SetupStep | null {
  const steps = stepsFor(offers);
  return steps[steps.indexOf(step) + by] ?? null;
}

/** A partner that had a pitch or an event before the wizard. Its owner is never led through it, but can open a step from the list (MED-81). */
export function isExempt({ isStarted, done }: Pick<Setup, "isStarted" | "done">): boolean {
  return !isStarted && (done.includes("pitches") || done.includes("first"));
}

/** Whether the owner still has setting up to do. */
export function isSetupOpen(setup: Setup): boolean {
  return !setup.closedAt && openStep(setup) !== null && !isExempt(setup);
}

/** One line of the list of what's left: a step of the wizard, or the second sign-in step (MED-44). */
export type SetupItem = { item: SetupStep | "second-step"; isDone: boolean };

/**
 * What the calendar shows the owner of a partner that is through with the wizard (MED-81): every step, ticked or
 * not, and nothing at all once they're all done. "Just me" answers the team step, so a skipped one isn't left.
 * A partner that never used the wizard sees only what it needs. `secondStep` is null when it isn't offered.
 */
export function setupList(setup: Setup, secondStep: { isOn: boolean } | null): SetupItem[] {
  const { isStarted, offers, done, skipped } = setup;
  const isPlaceMissing = done.includes("pitches") && !done.includes("place");
  const steps = isStarted ? stepsFor(offers).filter((step) => done.includes(step) || !(step === "team" && skipped.includes(step))) : isPlaceMissing ? (["place"] as const) : [];
  const items: SetupItem[] = [...steps.map((step) => ({ item: step, isDone: done.includes(step) })), ...(secondStep ? [{ item: "second-step" as const, isDone: secondStep.isOn }] : [])];
  return items.some(({ isDone }) => !isDone) ? items : [];
}
