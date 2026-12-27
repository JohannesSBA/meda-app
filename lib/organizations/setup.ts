import { eq, sql } from "drizzle-orm";
import type { Database } from "@/lib/db/client";
import { organizationSetups, organizations } from "@/lib/db/schema";
import { readFeatureFlag } from "@/lib/feature-flags/queries";
import type { StartedFacts } from "@/lib/organizations/first-thing";
import { lockOwned } from "@/lib/organizations/queries";
import { isExempt, stepBeside, type PartnerOffer, type Setup, type SetupStep } from "@/lib/organizations/setup-rules";

/** How far a partner is with setting up, and the owner's answers to it (MED-76). */

export async function findSetup(db: Database, organizationId: string): Promise<Setup> {
  const [row] = await db
    .select({
      setup: organizationSetups,
      hasPlace: sql<boolean>`${organizations.area} is not null`,
      hasPitch: sql<boolean>`exists (select 1 from organization_spaces s where s.organization_id = ${organizationId} and s.retired_at is null)`,
      hasTeam: sql<boolean>`exists (select 1 from organization_members m where m.organization_id = ${organizationId} and m.role <> 'owner') or exists (select 1 from organization_invites i where i.organization_id = ${organizationId} and i.role <> 'owner')`,
      hasEvent: sql<boolean>`exists (select 1 from events e where e.organization_id = ${organizationId})`,
    })
    .from(organizations)
    .leftJoin(organizationSetups, eq(organizationSetups.organizationId, organizations.id))
    .where(eq(organizations.id, organizationId));
  if (!row) throw new Error(`No partner ${organizationId}`);
  const { setup, hasPlace, hasPitch, hasTeam, hasEvent } = row;
  const isDone: Record<SetupStep, boolean> = { welcome: Boolean(setup?.offers), pitches: hasPitch, place: hasPlace, team: hasTeam, first: hasEvent };
  return {
    // Hiding the list alone (MED-81) doesn't start anything.
    isStarted: setup !== null && Boolean(setup.offers || setup.skippedSteps.length > 0 || setup.closedAt),
    offers: setup?.offers ?? null,
    done: (Object.keys(isDone) as SetupStep[]).filter((step) => isDone[step]),
    skipped: setup?.skippedSteps ?? [],
    closedAt: setup?.closedAt ?? null,
    listHiddenAt: setup?.listHiddenAt ?? null,
  };
}

/** Whatever the partner ever had counts, cancelled or long ago too, but not money someone removed again. */
export async function findStarted(db: Database, organizationId: string): Promise<StartedFacts> {
  const [{ offers, done }, [row]] = await Promise.all([
    findSetup(db, organizationId),
    db
      .select({
        hasOwnEvent: sql<boolean>`exists (select 1 from events e where e.organization_id = ${organizationId} and not e.is_rental)`,
        hasBooking: sql<boolean>`exists (select 1 from bookings b join events e on e.id = b.event_id where e.organization_id = ${organizationId})`,
        hasMoney: sql<boolean>`exists (select 1 from money_entries m where m.organization_id = ${organizationId} and m.removed_at is null)`,
      })
      .from(organizations)
      .where(eq(organizations.id, organizationId)),
  ]);
  return { offers, done, ...row };
}

/** Where the owner goes on: a step, "done" right after the last one, or null for the calendar, also from a step they came back to later. */
export type NextStep = SetupStep | "done" | null;
export type SetupChange = { ok: true; next: NextStep } | { ok: false; reason: "not-owner" | "feature-disabled" };

/** Runs a change to the setup of the partner `ownerId` owns, one at a time. */
async function changeSetup(db: Database, ownerId: string, change: (tx: Database, organizationId: string) => Promise<NextStep>): Promise<SetupChange> {
  return db.transaction(async (tx) => {
    const organization = await lockOwned(tx, ownerId);
    if (!organization) return { ok: false, reason: "not-owner" };
    if (!(await readFeatureFlag(tx, "partner_onboarding"))) return { ok: false, reason: "feature-disabled" };
    return { ok: true, next: await change(tx, organization.id) };
  });
}

async function save(tx: Database, organizationId: string, values: Partial<Omit<typeof organizationSetups.$inferInsert, "organizationId">>): Promise<void> {
  await tx.insert(organizationSetups).values({ organizationId, ...values }).onConflictDoUpdate({ target: organizationSetups.organizationId, set: values });
}

export function saveOffers(db: Database, { ownerId, offers, now }: { ownerId: string; offers: PartnerOffer; now: Date }): Promise<SetupChange> {
  return changeSetup(db, ownerId, async (tx, organizationId) => {
    const setup = await findSetup(tx, organizationId);
    const isOver = setup.closedAt !== null || isExempt(setup);
    // Closed for an exempt partner, or the answer alone would open the wizard for it.
    await save(tx, organizationId, { offers, ...(isExempt(setup) ? { closedAt: now } : {}) });
    return isOver ? null : stepBeside("welcome", offers, 1);
  });
}

/** Goes on from a step. One that isn't done counts as skipped; after the last one, setting up is over. */
export function leaveStep(db: Database, { ownerId, step, now }: { ownerId: string; step: SetupStep; now: Date }): Promise<SetupChange> {
  return changeSetup(db, ownerId, async (tx, organizationId) => {
    const setup = await findSetup(tx, organizationId);
    // Nothing to remember for a partner outside the wizard: what it still needs shows in its data.
    if (isExempt(setup)) return null;
    const { offers, done, skipped, closedAt } = setup;
    const next = stepBeside(step, offers, 1);
    const isSkipped = !done.includes(step) && !skipped.includes(step);
    await save(tx, organizationId, { skippedSteps: isSkipped ? [...skipped, step] : [...skipped], closedAt: closedAt ?? (next ? null : now) });
    return closedAt ? null : (next ?? "done");
  });
}

/** "Finish later": the owner works without the wizard, and can come back to it. */
export function putOffSetup(db: Database, { ownerId, now }: { ownerId: string; now: Date }): Promise<SetupChange> {
  return changeSetup(db, ownerId, async (tx, organizationId) => {
    if (!isExempt(await findSetup(tx, organizationId))) await save(tx, organizationId, { closedAt: now });
    return null;
  });
}

/** Hides the list of what's left from the calendar, or brings it back (MED-81). */
export function setListHidden(db: Database, { ownerId, isHidden, now }: { ownerId: string; isHidden: boolean; now: Date }): Promise<SetupChange> {
  return changeSetup(db, ownerId, async (tx, organizationId) => {
    await save(tx, organizationId, { listHiddenAt: isHidden ? now : null });
    return null;
  });
}
