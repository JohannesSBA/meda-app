import { isSetupOpen, openStep, setupList, stepsFor, type Setup, type SetupStep } from "@/lib/organizations/setup-rules";

/** How far a partner's owner got with setting up, as admins see it (MED-86). Pure, and from the same `Setup` as the wizard. */

export type SetupProgress = { since: Date | null } & (
  | { state: "joined" }
  | { state: "setting-up"; step: SetupStep }
  /** Through with the wizard, or never in it. `missing` is what the owner's own list still shows. */
  | { state: "set-up"; missing: SetupStep[] }
);

export function setupProgress(setup: Setup, joinedAt: Date): SetupProgress {
  const step = openStep(setup);
  if (isSetupOpen(setup) && step) return setup.isStarted ? { state: "setting-up", step, since: joinedAt } : { state: "joined", since: joinedAt };
  const missing = setupList(setup, null).flatMap(({ item, isDone }) => (isDone || item === "second-step" ? [] : [item]));
  return { state: "set-up", missing, since: setup.closedAt };
}

export type StepState = "done" | "skipped" | "open";

/** Every step this partner gets and what became of it. */
export function stepStates({ offers, done, skipped }: Setup): { step: SetupStep; state: StepState }[] {
  return stepsFor(offers).map((step) => ({ step, state: done.includes(step) ? "done" : skipped.includes(step) ? "skipped" : "open" }));
}
