// @vitest-environment node
import { readFileSync } from "node:fs";
import { asc, sql } from "drizzle-orm";
import { afterAll, beforeAll, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { bookings, events, userProfiles } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";

// Migration 0021 (issue #84) adds user_profiles.created_at for "On Meda since" and backfills it
// for people Meda already knows. Replays it on a database from before it.
let db: Database;
let close: () => Promise<void>;

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

const day = (n: number) => new Date(Date.UTC(2026, 11, n));

it("uses the earliest sign of each person, and Neon Auth's sign-up date where it exists", async () => {
  await db.execute(sql`alter table user_profiles drop column created_at`);
  await db.execute(sql`insert into user_profiles (user_id, name, updated_at) values
    ('host', 'Abebe', ${day(10).toISOString()}::timestamptz),
    ('guest', 'Tirunesh', ${day(10).toISOString()}::timestamptz),
    ('signed-up', 'Derartu', ${day(10).toISOString()}::timestamptz),
    ('quiet', 'Haile', ${day(10).toISOString()}::timestamptz)`);
  const [{ id }] = await db
    .insert(events)
    .values({
      title: "Run",
      kind: "run-club",
      venue: "Meskel Square",
      area: "Kirkos",
      latitude: 9.01,
      longitude: 38.76,
      startsAt: day(20),
      durationMinutes: 60,
      priceSantim: 0,
      capacity: 10,
      organizerId: "host",
      createdAt: day(3),
    })
    .returning({ id: events.id });
  await db.insert(bookings).values({ eventId: id, userId: "guest", spots: 1, status: "confirmed", createdAt: day(5) });
  // What Neon Auth keeps on Neon; local Postgres has no such schema.
  await db.execute(sql`create schema neon_auth`);
  await db.execute(sql`create table neon_auth."user" (id uuid primary key, "createdAt" timestamptz not null)`);
  await db.execute(sql`insert into neon_auth."user" (id, "createdAt") values ('00000000-0000-4000-8000-000000000001', ${day(1).toISOString()}::timestamptz)`);
  await db.execute(sql`update user_profiles set user_id = '00000000-0000-4000-8000-000000000001' where user_id = 'signed-up'`);

  const statements = readFileSync("drizzle/0021_add_profile_created_at.sql", "utf8").split("--> statement-breakpoint");
  for (const statement of statements) await db.execute(sql.raw(statement));

  const rows = await db.select({ name: userProfiles.name, createdAt: userProfiles.createdAt }).from(userProfiles).orderBy(asc(userProfiles.name));
  expect(rows).toEqual([
    { name: "Abebe", createdAt: day(3) },
    { name: "Derartu", createdAt: day(1) },
    { name: "Haile", createdAt: day(10) },
    { name: "Tirunesh", createdAt: day(5) },
  ]);
});
