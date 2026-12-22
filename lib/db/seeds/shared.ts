import { createHash } from "node:crypto";
import { like, sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import type { Database } from "@/lib/db/client";

/**
 * One area's made-up data. Areas are listed in `index.ts` in the order they are filled, so a later
 * area can point at rows of an earlier one; they are cleared in the opposite order.
 */
export type SeedArea = {
  name: string;
  /** Deletes the rows this area wrote on an earlier run, and nothing else. */
  clear(db: Database): Promise<void>;
  /** Writes the rows. Every time is worked out from `now`, so upcoming events stay upcoming. */
  fill(db: Database, now: Date): Promise<void>;
};

const ID_PREFIX = "5eed0000";
const PERSON_PREFIX = "seed-";

/** The same id for the same name on every run. The prefix is how a later run finds its rows again. */
export function seedId(name: string): string {
  const hash = createHash("sha256").update(name).digest("hex");
  return `${ID_PREFIX}-${hash.slice(0, 4)}-4${hash.slice(4, 7)}-8${hash.slice(7, 10)}-${hash.slice(10, 22)}`;
}

/** Whether a row, found by its uuid column, was written by the seeds. */
export function isSeeded(id: AnyPgColumn): SQL {
  return sql`${id}::text like ${`${ID_PREFIX}-%`}`;
}

/** Whether a person, found by their text id, was written by the seeds. */
export function isSeededPerson(userId: AnyPgColumn): SQL {
  return like(userId, `${PERSON_PREFIX}%`);
}

export function personId(name: string): string {
  return `${PERSON_PREFIX}${name}`;
}

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export function minutesFrom(time: Date, minutes: number): Date {
  return new Date(time.getTime() + minutes * MINUTE);
}

export function daysFrom(time: Date, days: number): Date {
  return new Date(time.getTime() + days * DAY);
}

/** `hour` o'clock UTC, `days` away from now. Addis Ababa is three hours ahead. */
export function onDay(now: Date, days: number, hour: number): Date {
  const day = daysFrom(now, days);
  day.setUTCHours(hour, 0, 0, 0);
  return day;
}
