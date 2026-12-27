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
  /** Whether the owner answered or skipped anything yet. */
  isStarted: boolean;
  offers: PartnerOffer | null;
  /** Steps the partner's own data shows as done, whoever did them and wherever. */
  done: readonly SetupStep[];
  skipped: readonly SetupStep[];
  closedAt: Date | null;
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

/** The first step neither done nor skipped: where the owner goes on. Null when nothing is left. */
export function openStep({ offers, done, skipped }: Pick<Setup, "offers" | "done" | "skipped">): SetupStep | null {
  return stepsFor(offers).find((step) => !done.includes(step) && !skipped.includes(step)) ?? null;
}

/** The step before or after this one, or null at either end. */
export function stepBeside(step: SetupStep, offers: PartnerOffer | null, by: 1 | -1): SetupStep | null {
  const steps = stepsFor(offers);
  return steps[steps.indexOf(step) + by] ?? null;
}

/** Whether the owner still has setting up to do. A partner that had a pitch or an event before the wizard never does. */
export function isSetupOpen(setup: Setup): boolean {
  if (setup.closedAt || openStep(setup) === null) return false;
  return setup.isStarted || !(setup.done.includes("pitches") || setup.done.includes("first"));
}
