import { sql } from "drizzle-orm";
import {
  check,
  doublePrecision,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Database schema: the single source of truth for Meda's tables.
 * After changing it, run `npm run db:generate` to write a migration into `drizzle/`.
 *
 * Times are `timestamptz` and always stored in UTC (AGENTS.md §10).
 * Money is an integer number of santim (1 ETB = 100 santim).
 */

export const events = pgTable(
  "events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    title: text("title").notNull(),
    /** Free text for now ("Pickup game", "League match"); sport-specific details come later. */
    kind: text("kind").notNull(),
    venue: text("venue").notNull(),
    area: text("area").notNull(),
    /** Venue position, used by the map to load only events in the visible area. */
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    priceSantim: integer("price_santim").notNull(),
    capacity: integer("capacity").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("events_starts_at_idx").on(table.startsAt),
    index("events_location_idx").on(table.latitude, table.longitude),
    check("events_title_not_blank", sql`length(trim(${table.title})) > 0`),
    check("events_duration_positive", sql`${table.durationMinutes} > 0`),
    check("events_price_not_negative", sql`${table.priceSantim} >= 0`),
    check("events_capacity_positive", sql`${table.capacity} > 0`),
    check("events_latitude_range", sql`${table.latitude} between -90 and 90`),
    check("events_longitude_range", sql`${table.longitude} between -180 and 180`),
  ],
);

export type EventRow = typeof events.$inferSelect;
export type NewEventRow = typeof events.$inferInsert;
