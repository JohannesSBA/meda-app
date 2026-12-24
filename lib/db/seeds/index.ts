import type { Database } from "@/lib/db/client";
import { activity } from "@/lib/db/seeds/activity";
import { admin } from "@/lib/db/seeds/admin";
import { bookings } from "@/lib/db/seeds/bookings";
import { events } from "@/lib/db/seeds/events";
import { groups } from "@/lib/db/seeds/groups";
import { money } from "@/lib/db/seeds/money";
import { payouts } from "@/lib/db/seeds/payouts";
import { partners } from "@/lib/db/seeds/partners";
import { people } from "@/lib/db/seeds/people";
import { pictures } from "@/lib/db/seeds/pictures";
import { series } from "@/lib/db/seeds/series";
import type { SeedArea } from "@/lib/db/seeds/shared";

/** Filled in this order and cleared in the opposite one. A new feature adds its area here. */
const AREAS: readonly SeedArea[] = [people, partners, series, groups, events, pictures, bookings, money, payouts, activity, admin];

/**
 * Puts Meda's made-up test data into a migrated database, all or nothing. Run again, it puts the
 * seeded rows back to how they began, with dates counted from `now`, and keeps rows people made
 * themselves, except bookings and payments on a seeded event, which go with that event.
 */
export async function seedDatabase(db: Database, now: Date): Promise<void> {
  await db.transaction(async (tx) => {
    for (const area of [...AREAS].reverse()) await area.clear(tx);
    for (const area of AREAS) await area.fill(tx, now);
  });
}

/** This machine, or the `postgres` service in compose.yaml as other containers see it. */
const LOCAL_HOSTS: readonly string[] = ["localhost", "127.0.0.1", "[::1]", "postgres"];

/** Refuses any database that isn't a local one, so made-up events can't reach the live site. */
export function assertLocalDatabase(url: string): void {
  const { hostname } = new URL(url);
  if (!LOCAL_HOSTS.includes(hostname)) {
    throw new Error(`Test data only goes into a local database, and DATABASE_URL points at ${hostname}. Use the one from \`npm run db:up\`.`);
  }
}
