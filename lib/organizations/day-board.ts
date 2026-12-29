import type { SpaceClosureRow } from "@/lib/db/schema";
import type { DayHours } from "@/lib/organizations/space-setup-rules";

/** One day on a pitch: what's on, when it's closed and which hours are free (MED-61). Pure; minutes count from midnight in Addis Ababa. */

const DAY_MINUTES = 24 * 60;
const HOUR = 60;

/** When a pitch is taken to be open while its owner hasn't set hours. */
const USUAL_HOURS = { opensMinute: 6 * HOUR, closesMinute: DAY_MINUTES } as const;

/** The shortest gap worth offering. */
const MIN_FREE_MINUTES = 30;

type Timed = { startsAt: Date; durationMinutes: number };
/** Minutes after midnight. */
export type Stretch = { from: number; to: number };
export type DayBlock<Event> =
  | (Stretch & { kind: "event"; event: Event })
  | (Stretch & { kind: "closed"; reason: string })
  /** `minutes` is how long a booking from here is suggested to be: an hour, or what is left before the next thing. */
  | (Stretch & { kind: "free"; minutes: number });

export type PitchDay<Event> = {
  /** Null when it's closed all day. */
  open: Stretch | null;
  blocks: DayBlock<Event>[];
};

/** The part of a day that something from `startsAt` to `endsAt` takes. It may have started the day before, or go on into the next. */
export function within(dayStart: Date, startsAt: Date, endsAt: Date): Stretch {
  const minutes = (at: Date) => Math.min(Math.max((at.getTime() - dayStart.getTime()) / 60_000, 0), DAY_MINUTES);
  return { from: minutes(startsAt), to: minutes(endsAt) };
}

/** What is left of `open` around `busy`, which comes soonest first. */
export function gaps(open: Stretch, busy: readonly Stretch[]): Stretch[] {
  const free: Stretch[] = [];
  let from = open.from;
  for (const stretch of busy) {
    if (stretch.from > from) free.push({ from, to: Math.min(stretch.from, open.to) });
    from = Math.max(from, stretch.to);
  }
  if (from < open.to) free.push({ from, to: open.to });
  return free.filter((gap) => gap.to > gap.from);
}

/** A gap cut at every whole hour, leaving out what is over at `nowMinute` and scraps too short to play in. */
function freeHours(gap: Stretch, nowMinute: number): (Stretch & { kind: "free"; minutes: number })[] {
  const hours: (Stretch & { kind: "free"; minutes: number })[] = [];
  for (let from = gap.from; from < gap.to; from = Math.floor(from / HOUR + 1) * HOUR) {
    const to = Math.min(Math.floor(from / HOUR + 1) * HOUR, gap.to);
    if (to - from >= MIN_FREE_MINUTES && to > nowMinute) hours.push({ kind: "free", from, to, minutes: Math.min(HOUR, Math.floor((gap.to - from) / MIN_FREE_MINUTES) * MIN_FREE_MINUTES) });
  }
  return hours;
}

type DayInput<Event> = {
  dayStart: Date;
  weekday: number;
  /** Every weekday's hours; none at all means the owner hasn't set any. */
  hours: readonly DayHours[];
  events: readonly Event[];
  closures: readonly Pick<SpaceClosureRow, "reason" | "startsAt" | "endsAt">[];
  now: Date;
};

export function pitchDay<Event extends Timed>({ dayStart, weekday, hours, events, closures, now }: DayInput<Event>): PitchDay<Event> {
  const set = hours.length > 0 ? hours.find((day) => day.weekday === weekday) : USUAL_HOURS;
  const open = set ? { from: set.opensMinute, to: set.closesMinute } : null;
  const busy: DayBlock<Event>[] = [
    ...events.map((event) => ({ kind: "event" as const, event, ...within(dayStart, event.startsAt, new Date(event.startsAt.getTime() + event.durationMinutes * 60_000)) })),
    ...closures.map(({ reason, startsAt, endsAt }) => ({ kind: "closed" as const, reason, ...within(dayStart, startsAt, endsAt) })),
  ].sort((a, b) => a.from - b.from);
  const nowMinute = (now.getTime() - dayStart.getTime()) / 60_000;
  const free = open ? gaps(open, busy).flatMap((gap) => freeHours(gap, nowMinute)) : [];
  return { open, blocks: [...busy, ...free].sort((a, b) => a.from - b.from) };
}

/** The first free hour on any of these pitches that hasn't started at `nowMinute`, and which pitch it's on. */
export function firstFree<Pitch extends PitchDay<unknown>>(pitches: readonly Pitch[], nowMinute: number): { pitch: Pitch; from: number; minutes: number } | null {
  let first: { pitch: Pitch; from: number; minutes: number } | null = null;
  for (const pitch of pitches) {
    for (const block of pitch.blocks) {
      if (block.kind === "free" && block.from >= nowMinute && (!first || block.from < first.from)) first = { pitch, from: block.from, minutes: block.minutes };
    }
  }
  return first;
}

/** The whole hours the board covers: every pitch's opening hours, and anything outside them. A plain day when all are closed. */
export function boardHours(pitches: readonly PitchDay<unknown>[]): Stretch {
  const shown = pitches.flatMap(({ open, blocks }) => [...(open ? [open] : []), ...blocks]);
  if (shown.length === 0) return { from: 8, to: 20 };
  return { from: Math.floor(Math.min(...shown.map(({ from }) => from)) / HOUR), to: Math.ceil(Math.max(...shown.map(({ to }) => to)) / HOUR) };
}
