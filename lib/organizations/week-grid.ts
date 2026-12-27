import { addisAbabaTime } from "@/lib/time";

/** Where events sit in the calendar's week grid on a computer (MED-56). Pure. */

const DAY_MINUTES = 24 * 60;

/** The hours a week always shows, so an almost empty one still looks like a day. */
const USUAL_HOURS = { from: 8, to: 20 } as const;

/** The shortest box that still fits a line of text. A shorter event is drawn this long, so nothing covers it. */
const MIN_BOX_MINUTES = 30;

type Timed = { startsAt: Date; durationMinutes: number };

/** One event's box: minutes from midnight in Addis Ababa, and which of `lanes` side by side it takes. */
export type PlacedEvent<Event> = { event: Event; from: number; to: number; lane: number; lanes: number };

/** From when to when an event is drawn. One that runs past midnight stops at the end of its day. */
function boxOf({ startsAt, durationMinutes }: Timed): { from: number; to: number } {
  const [hours, minutes] = addisAbabaTime(startsAt).split(":").map(Number);
  const from = Math.min(hours * 60 + minutes, DAY_MINUTES - MIN_BOX_MINUTES);
  return { from, to: Math.min(from + Math.max(durationMinutes, MIN_BOX_MINUTES), DAY_MINUTES) };
}

/** A day's events with those that overlap side by side. Takes them soonest first. */
export function placeDay<Event extends Timed>(events: readonly Event[]): PlacedEvent<Event>[] {
  const placed: PlacedEvent<Event>[] = [];
  // Events that overlap, directly or through one between them, share the width equally.
  let cluster: PlacedEvent<Event>[] = [];
  let laneEnds: number[] = [];
  const closeCluster = () => {
    for (const box of cluster) box.lanes = laneEnds.length;
    cluster = [];
    laneEnds = [];
  };
  for (const event of events) {
    const box = boxOf(event);
    if (laneEnds.every((end) => end <= box.from)) closeCluster();
    const free = laneEnds.findIndex((end) => end <= box.from);
    const lane = free === -1 ? laneEnds.length : free;
    laneEnds[lane] = box.to;
    const next = { event, ...box, lane, lanes: 1 };
    cluster.push(next);
    placed.push(next);
  }
  closeCluster();
  return placed;
}

/** The whole hours a week's grid covers: the usual ones, and earlier or later when an event needs it. */
export function hoursShown(boxes: readonly { from: number; to: number }[]): { from: number; to: number } {
  return {
    from: Math.min(USUAL_HOURS.from, ...boxes.map((box) => Math.floor(box.from / 60))),
    to: Math.max(USUAL_HOURS.to, ...boxes.map((box) => Math.ceil(box.to / 60))),
  };
}
