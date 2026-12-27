import type { EventSeriesRow, SpaceClosureRow } from "@/lib/db/schema";

/** A partner's pitches and rooms (MED-58). Pure. */

export const SPACE_LIMITS = { nameMax: 40, /** Retired ones count too. */ count: 20 } as const;

/** A pitch's name as typed in its form, or what is wrong with it. */
export function parseSpaceName(typed: FormDataEntryValue | null): { ok: true; name: string } | { ok: false; reason: "required" | "too-long" } {
  const name = String(typed ?? "").replace(/\s+/g, " ").trim();
  if (!name) return { ok: false, reason: "required" };
  return name.length > SPACE_LIMITS.nameMax ? { ok: false, reason: "too-long" } : { ok: true, name };
}

/** A stretch of time on a pitch: an event, a pitch booked by one guest (MED-61), or a closure titled with its reason (MED-60). `slotName` is what to call it. */
export type Slot = Pick<EventSeriesRow, "title" | "durationMinutes"> & { startsAt: Date; isClosure?: true; isRental?: boolean };
export type Clash = { slot: Slot; with: Slot };

export function slotEnd({ startsAt, durationMinutes }: Slot): number {
  return startsAt.getTime() + durationMinutes * 60_000;
}

export function closureSlot({ reason, startsAt, endsAt }: Pick<SpaceClosureRow, "reason" | "startsAt" | "endsAt">): Slot {
  return { title: reason, startsAt, durationMinutes: (endsAt.getTime() - startsAt.getTime()) / 60_000, isClosure: true };
}

/** One may start the moment the other ends. */
function overlap(a: Slot, b: Slot): boolean {
  return a.startsAt.getTime() < slotEnd(b) && b.startsAt.getTime() < slotEnd(a);
}

/** The slots that something in `taken`, or an earlier one of them, is in the way of. */
export function findClashes(slots: readonly Slot[], taken: readonly Slot[]): Clash[] {
  return slots.flatMap((slot, index) => {
    const blocker = [...taken, ...slots.slice(0, index)].find((other) => overlap(slot, other));
    return blocker ? [{ slot, with: blocker }] : [];
  });
}
