import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  time,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  type AnyPgColumn,
} from "drizzle-orm/pg-core";
import { ADMIN_ACTIONS, ADMIN_REASON_MAX, ADMIN_TARGETS } from "@/lib/admin/rules";
import { BOOKING_CHANGES, type BookingWas } from "@/lib/bookings/history-rules";
import { HOST_MESSAGE_MAX } from "@/lib/events/emails";
import { EVENT_PAYMENTS } from "@/lib/events/payment";
import { EVENT_VISIBILITIES } from "@/lib/events/visibility";
import { GROUP_KINDS, GROUP_ROLES } from "@/lib/groups/rules";
import { ALL_MONEY_CATEGORIES, MONEY_CATEGORIES, MONEY_KINDS } from "@/lib/money/rules";
import { NOTIFICATION_KINDS } from "@/lib/notifications/kinds";
import { DEAL_PERIODS, ORGANIZATION_ROLES, type OrganizationRole } from "@/lib/organizations/rules";
import { PARTNER_OFFERS, SETUP_STEPS } from "@/lib/organizations/setup-rules";
import { REPORT_NOTE_MAX, REPORT_REASONS } from "@/lib/reports/rules";
import { SECURITY_EVENTS, type AnyLimit } from "@/lib/security-log/rules";
import { REVIEW_FLAGS } from "@/lib/review/rules";
import { CHECK_IN_PROBLEMS } from "@/lib/tickets/rules";
import { SERIES_LIMITS, SERIES_REPEATS } from "@/lib/series/rules";
import { PAYOUT_REVIEW_REASONS, PAYOUT_STATUSES } from "@/lib/payouts/release";
import { DIRECT_PAYMENT_METHODS } from "@/lib/payments/direct-rules";
import { PAYMENT_STATUSES, REFUND_METHODS } from "@/lib/payments/rules";
import { GALLERY_PICTURE_MAX_BYTES, GALLERY_PICTURE_TYPES } from "@/lib/pictures/rules";
import { PROFILE_PICTURE_MAX_BYTES, PROFILE_PICTURE_TYPES } from "@/lib/profile/picture-rules";

/**
 * Database schema: the single source of truth for Meda's tables.
 * After changing it, run `npm run db:generate` to write a migration into `drizzle/`.
 *
 * Nothing is ever dropped or renamed in the database. A column or table no longer in use stays here with
 * `obsolete` in front of its key: `obsoleteKind: text("kind")` (docs/releasing.md, "Migrations only add").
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
    /**
     * Id of the person hosting the event. Null only for events created before hosts were
     * recorded.
     */
    organizerId: text("organizer_id"),
    /**
     * The partner running it (MED-18): its team runs it, each by their role (`runsEvent` in lib/events/rules.ts), and
     * `organizerId` is the partner's owner, who is paid for it. Null for everyone else's events.
     */
    organizationId: uuid("organization_id").references((): AnyPgColumn => organizations.id, { onDelete: "restrict" }),
    /**
     * Who can open and book it (MED-19): only the partner and guests already booked, anyone with the
     * link, or everyone. Only a partner's event can be anything but public.
     */
    visibility: text("visibility", { enum: EVENT_VISIBILITIES }).notNull().default("public"),
    /**
     * How guests pay (MED-35): through Meda and Chapa, or the partner directly. Only a partner's event
     * with a price can be paid directly.
     */
    payment: text("payment", { enum: EVENT_PAYMENTS }).notNull().default("online"),
    /** When the host cancelled it (issue #32). Cancelled events leave search and the map; their bookings are cancelled too. */
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "date" }),
    /** The group this is a game of (issue #34), if any. Deleting the group keeps the event. */
    groupId: uuid("group_id").references((): AnyPgColumn => groups.id, { onDelete: "set null" }),
    /**
     * Only members of `groupId` can book. Such events stay out of search, the map and the dashboard.
     * If the group is deleted, nobody can book any more spots.
     */
    membersOnly: boolean("members_only").notNull().default(false),
    /**
     * When enough guests who booked reported the event (issue #85): no new bookings or payments,
     * and Meda holds the host's payout for an admin. Cleared when an admin dismisses the reports.
     */
    salesPausedAt: timestamp("sales_paused_at", { withTimezone: true, mode: "date" }),
    /**
     * When a red flag sent this paid event to an admin (issue #86, lib/review/rules.ts): it stays out
     * of public lists, and no one can book or pay, until an admin lets it go live (clears this) or
     * removes it. `reviewFlags` says why; it is kept after an admin clears the hold, for the record.
     */
    reviewHeldAt: timestamp("review_held_at", { withTimezone: true, mode: "date" }),
    /**
     * Set when a banned host deleted their account. The ban goes with the account, so this keeps
     * their events hidden and closed for good (hostBannedSql in lib/admin/ban-sql.ts).
     */
    bannedHostLeftAt: timestamp("banned_host_left_at", { withTimezone: true, mode: "date" }),
    reviewFlags: text("review_flags", { enum: REVIEW_FLAGS }).array().notNull().default(sql`'{}'::text[]`),
    /** The partner's pitch or room it is on (MED-58), if any. No two events that go ahead overlap on one (`checkSpaceFree`). */
    spaceId: uuid("space_id"),
    /**
     * A whole pitch booked by one guest (MED-61, lib/bookings/rentals.ts), rather than an event people book spots
     * at: it has one booking, for one spot at the whole price, and only the partner sees it.
     */
    isRental: boolean("is_rental").notNull().default(false),
    /** The recurring event it is a date of (MED-53), if any. */
    seriesId: uuid("series_id").references((): AnyPgColumn => eventSeries.id, { onDelete: "restrict" }),
    /** The day its series planned it for, in Addis Ababa. It stays when this date is moved, so the series never makes that day twice. */
    seriesDate: date("series_date", { mode: "string" }),
    /** When someone changed this date on its own (MED-54). A change to its series' later dates then leaves it alone. */
    seriesEditedAt: timestamp("series_edited_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("events_starts_at_idx").on(table.startsAt),
    index("events_group_idx").on(table.groupId, table.startsAt),
    index("events_location_idx").on(table.latitude, table.longitude),
    index("events_organizer_idx").on(table.organizerId, table.startsAt),
    index("events_organization_idx").on(table.organizationId, table.startsAt).where(sql`${table.organizationId} is not null`),
    index("events_space_idx").on(table.spaceId, table.startsAt).where(sql`${table.spaceId} is not null`),
    // With the partner's id, so an event can never be on another partner's pitch.
    foreignKey({ name: "events_space_fk", columns: [table.spaceId, table.organizationId], foreignColumns: [organizationSpaces.id, organizationSpaces.organizationId] }).onDelete("restrict"),
    check("events_space_needs_partner", sql`${table.spaceId} is null or ${table.organizationId} is not null`),
    index("events_review_held_idx").on(table.reviewHeldAt).where(sql`${table.reviewHeldAt} is not null`),
    uniqueIndex("events_series_date_idx").on(table.seriesId, table.seriesDate),
    check("events_series_whole", sql`(${table.seriesId} is null) = (${table.seriesDate} is null)`),
    check("events_series_edited_needs_series", sql`${table.seriesEditedAt} is null or ${table.seriesId} is not null`),
    check("events_series_needs_partner", sql`${table.seriesId} is null or ${table.organizationId} is not null`),
    check("events_rental_shape", sql`not ${table.isRental} or (${table.spaceId} is not null and ${table.visibility} = 'private' and ${table.capacity} = 1 and ${table.seriesId} is null)`),
    check("events_visibility_valid", sql`${table.visibility} in ('private', 'link', 'public')`),
    check("events_hidden_needs_partner", sql`${table.visibility} = 'public' or ${table.organizationId} is not null`),
    check("events_payment_valid", sql`${table.payment} in ('online', 'direct')`),
    check("events_direct_needs_partner_and_price", sql`${table.payment} = 'online' or (${table.organizationId} is not null and ${table.priceSantim} > 0)`),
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

/**
 * Where a booking stands. `pending` until the payment is verified with Chapa (or straight to
 * `confirmed` for a free event); `cancelled` keeps the row for history but frees the spots.
 */
export const BOOKING_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

/**
 * Someone's spots at an event: one row per person per event. They booked with their Meda account
 * (`userId`), or a partner added them by hand (`contactId`, MED-34), never both.
 */
export const bookings = pgTable(
  "bookings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** The account that booked (see events.organizerId), or null when a partner added the booking by hand. */
    userId: text("user_id").references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    /** The partner's own guest, who may have no Meda account. */
    contactId: uuid("contact_id").references((): AnyPgColumn => organizationContacts.id, { onDelete: "restrict" }),
    spots: integer("spots").notNull(),
    status: text("status", { enum: BOOKING_STATUSES }).notNull().default("pending"),
    /**
     * Until when a `pending` booking holds its spots while the person pays (lib/bookings/rules.ts).
     * After it, the spots are free again. Null on older pending rows, which keep holding.
     */
    holdExpiresAt: timestamp("hold_expires_at", { withTimezone: true, mode: "date" }),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true, mode: "date" }),
    /** When the host checked the guest in at the event (issue #31). All the booking's spots arrive together. */
    checkedInAt: timestamp("checked_in_at", { withTimezone: true, mode: "date" }),
    /** The arrival (lib/tickets/arrivals.ts) that checked them in, so sending it again isn't a second entry. Null on older rows. */
    checkInId: uuid("check_in_id"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("bookings_event_user_idx").on(table.eventId, table.userId),
    index("bookings_user_idx").on(table.userId),
    uniqueIndex("bookings_event_contact_idx").on(table.eventId, table.contactId),
    index("bookings_contact_idx").on(table.contactId),
    check("bookings_one_guest", sql`num_nonnulls(${table.userId}, ${table.contactId}) = 1`),
    check("bookings_spots_positive", sql`${table.spots} > 0`),
    check(
      "bookings_status_known",
      sql`${table.status} in (${sql.raw(BOOKING_STATUSES.map((status) => `'${status}'`).join(", "))})`,
    ),
  ],
);

export type BookingRow = typeof bookings.$inferSelect;

/**
 * People a host let in while offline whose ticket turned out not to be good (MED-91): it had
 * already been used, or it isn't a confirmed booking for this event. Listed on the check-in screen.
 */
export const checkInProblems = pgTable(
  "check_in_problems",
  {
    /** The arrival's own id, made on the phone, so sending it twice records it once. */
    id: uuid("id").primaryKey(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Null when the ticket isn't one of this event's bookings. */
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    reason: text("reason", { enum: CHECK_IN_PROBLEMS }).notNull(),
    /** When they walked in, not when the phone sent it. */
    arrivedAt: timestamp("arrived_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("check_in_problems_event_idx").on(table.eventId, table.arrivedAt),
    check("check_in_problems_reason_known", sql`${table.reason} in (${oneOf(CHECK_IN_PROBLEMS)})`),
  ],
);

/**
 * One Chapa checkout for a booking (issue #30). The row, with its unique `tx_ref`, is stored
 * before checkout starts, so every callback and webhook can be matched. A booking can have several
 * (a failed try, then a new one). Payments are money records, so they outlive their booking: the
 * links are set to null when a booking or event is deleted, and the person's id is cleared when
 * their account is deleted.
 */
export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    txRef: text("tx_ref").notNull(),
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    /** Id of the payer; null once their account is deleted. */
    userId: text("user_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    /** Where the receipt goes, since Chapa's webhook can settle a payment with no one signed in. Cleared with the account. */
    payerEmail: text("payer_email"),
    amountSantim: integer("amount_santim").notNull(),
    /** Spots this checkout charged for. Settlement confirms the booking only if it still holds this many. */
    spots: integer("spots").notNull(),
    currency: text("currency").notNull().default("ETB"),
    status: text("status", { enum: PAYMENT_STATUSES }).notNull().default("initialized"),
    checkoutUrl: text("checkout_url"),
    /** Chapa's own reference for the transaction, once verified. */
    chapaReference: text("chapa_reference"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "date" }),
    /** Chapa's `ref_id` for the refund an admin asked for (issue #58). */
    refundReference: text("refund_reference"),
    /** How the money went back: through Chapa's refund API, or by hand in Chapa's dashboard. */
    refundMethod: text("refund_method", { enum: REFUND_METHODS }),
    /** Id of the admin who refunded it. */
    refundedBy: text("refunded_by"),
    refundRequestedAt: timestamp("refund_requested_at", { withTimezone: true, mode: "date" }),
    refundedAt: timestamp("refunded_at", { withTimezone: true, mode: "date" }),
    /**
     * The host's Chapa subaccount this checkout split to (issue #59), or null when the host had no
     * payout account yet: then all of it reached Meda, which owes the host their share.
     */
    payoutSubaccountId: text("payout_subaccount_id"),
    /** Meda's fee on this payment, fixed when checkout starts so a later fee change can't rewrite it. */
    medaFeeSantim: integer("meda_fee_santim").notNull().default(0),
  },
  (table) => [
    uniqueIndex("payments_tx_ref_idx").on(table.txRef),
    index("payments_status_idx").on(table.status),
    check(
      "payments_refund_method_known",
      sql`${table.refundMethod} is null or ${table.refundMethod} in (${sql.raw(REFUND_METHODS.map((method) => `'${method}'`).join(", "))})`,
    ),
    index("payments_booking_idx").on(table.bookingId),
    check("payments_amount_positive", sql`${table.amountSantim} > 0`),
    check(
      "payments_status_known",
      sql`${table.status} in (${sql.raw(PAYMENT_STATUSES.map((status) => `'${status}'`).join(", "))})`,
    ),
  ],
);

export type PaymentRow = typeof payments.$inferSelect;

/**
 * What guests paid a partner directly (MED-35): cash, a bank transfer or mobile money, as the
 * partner's team recorded it. Meda never holds this money, so payouts and refunds don't read it.
 */
export const directPayments = pgTable(
  "direct_payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "restrict" }),
    /** Null once the guest's account and its bookings are deleted: the amount stays as the partner's money record. */
    bookingId: uuid("booking_id").references(() => bookings.id, { onDelete: "set null" }),
    /** One booking by hand can hold a whole large event, whose price passes integer's 2^31 santim. */
    amountSantim: bigint("amount_santim", { mode: "number" }).notNull(),
    method: text("method", { enum: DIRECT_PAYMENT_METHODS }).notNull(),
    /** User id of who recorded it; null once their account is deleted. */
    recordedBy: text("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    /** When someone took it back: a mistake, or money given back. */
    undoneAt: timestamp("undone_at", { withTimezone: true, mode: "date" }),
    undoneBy: text("undone_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("direct_payments_standing_idx").on(table.bookingId).where(sql`${table.undoneAt} is null`),
    index("direct_payments_event_idx").on(table.eventId),
    check("direct_payments_amount_positive", sql`${table.amountSantim} > 0`),
    check("direct_payments_method_known", sql`${table.method} in (${sql.raw(DIRECT_PAYMENT_METHODS.map((method) => `'${method}'`).join(", "))})`),
  ],
);

export type DirectPaymentRow = typeof directPayments.$inferSelect;

/**
 * Where a host's share of their paid events goes (issue #59): their bank account, registered with
 * Chapa as a subaccount. Meda keeps only Chapa's subaccount id, the bank, the name on the account
 * and the account number's last four digits; the full number goes to Chapa and nowhere else.
 */
export const hostPayoutAccounts = pgTable("host_payout_accounts", {
  /** Id of the host. One account per host; adding another replaces it. */
  userId: text("user_id").primaryKey().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
  chapaSubaccountId: text("chapa_subaccount_id").notNull(),
  bankCode: text("bank_code").notNull(),
  bankName: text("bank_name").notNull(),
  accountName: text("account_name").notNull(),
  accountLast4: text("account_last4").notNull(),
  /**
   * When an admin verified this host for split payouts, and who (owner's hybrid model, issues
   * #82/#83). Until then checkouts for their events go out without the subaccount, so the money
   * stays with Meda and is paid out after the event (#82).
   */
  splitApprovedAt: timestamp("split_approved_at", { withTimezone: true, mode: "date" }),
  splitApprovedBy: text("split_approved_by"),
  /**
   * When the host last swapped this in for another account (MED-45); null for their first. Money
   * waits BANK_CHANGE_HOLD_HOURS after it (lib/payouts/release.ts).
   */
  replacedAt: timestamp("replaced_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

export type HostPayoutAccountRow = typeof hostPayoutAccounts.$inferSelect;

/**
 * Selling limits an admin changed for a host (issue #83). No row means the default: capped while
 * the host isn't approved for split payouts (lib/hosts/selling.ts).
 */
export const hostLimits = pgTable("host_limits", {
  /** Id of the host. */
  userId: text("user_id").primaryKey().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
  /** When an admin lifted the new-host cap, and who; null while the cap applies. */
  capsLiftedAt: timestamp("caps_lifted_at", { withTimezone: true, mode: "date" }),
  capsLiftedBy: text("caps_lifted_by"),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});
export type NewBookingRow = typeof bookings.$inferInsert;

/** People who play or organize together again and again (kinds and roles: lib/group-rules.ts). */
export const groups = pgTable(
  "groups",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    kind: text("kind", { enum: GROUP_KINDS }).notNull(),
    /** Where the group usually plays, such as "Bole". Empty when it moves around. */
    area: text("area").notNull().default(""),
    /** Id of whoever started the group. */
    createdBy: text("created_by").notNull(),
    /**
     * The secret in the group's invite link (/join/<code>, issue #34): 32 random hex characters.
     * Organizers can replace it, which stops the old link working.
     */
    inviteCode: text("invite_code")
      .notNull()
      .default(sql`replace(gen_random_uuid()::text, '-', '')`),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    /**
     * When a Meda admin verified the group (issue #79); null when it isn't verified. Renaming the
     * group clears it, so a verified name can't be swapped for another.
     */
    verifiedAt: timestamp("verified_at", { withTimezone: true, mode: "date" }),
    /** Id of the admin who verified it. Cleared if that admin deletes their account. */
    verifiedBy: text("verified_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  },
  (table) => [
    uniqueIndex("groups_invite_code_idx").on(table.inviteCode),
    check("groups_verified_by_needs_verified_at", sql`${table.verifiedBy} is null or ${table.verifiedAt} is not null`),
    /** No two groups share a name, ignoring case and outer spaces (issue #77). Named in GROUP_NAME_UNIQUE_INDEX. */
    uniqueIndex("groups_name_unique_idx").on(sql`lower(btrim(${table.name}))`),
    check("groups_name_not_blank", sql`length(trim(${table.name})) > 0`),
    check("groups_kind_known", sql`${table.kind} in (${sql.raw(GROUP_KINDS.map((kind) => `'${kind}'`).join(", "))})`),
  ],
);

/** Who belongs to which group: one row per person per group. */
export const groupMembers = pgTable(
  "group_members",
  {
    groupId: uuid("group_id")
      .notNull()
      .references(() => groups.id, { onDelete: "cascade" }),
    /** Their id in `users`. */
    userId: text("user_id").notNull().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    role: text("role", { enum: GROUP_ROLES }).notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.groupId, table.userId] }),
    index("group_members_user_idx").on(table.userId),
    check("group_members_role_known", sql`${table.role} in (${sql.raw(GROUP_ROLES.map((role) => `'${role}'`).join(", "))})`),
  ],
);

export type GroupRow = typeof groups.$inferSelect;
export type GroupMemberRow = typeof groupMembers.$inferSelect;

/** Raw bytes (Postgres `bytea`), read and written as a Uint8Array. */
const bytes = customType<{ data: Uint8Array; driverData: Uint8Array | Buffer | string }>({
  dataType: () => "bytea",
  toDriver: (value) => Buffer.from(value),
  fromDriver: (value) => {
    // PGlite can return bytea as "\x…" hex text; node-postgres returns a Buffer.
    if (typeof value === "string") return Uint8Array.from(Buffer.from(value.replace(/^\\x/, ""), "hex"));
    return Uint8Array.from(value);
  },
});

/**
 * Profile pictures people upload, already resized in the browser to a small square (limits in
 * lib/profile-picture.ts). Kept in Postgres so Meda needs no file storage
 * service yet; one row per person, replaced on each upload.
 */
export const profilePictures = pgTable(
  "profile_pictures",
  {
    /** Their id in `users`. */
    userId: text("user_id").primaryKey().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    contentType: text("content_type").notNull(),
    data: bytes("data").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "profile_pictures_type_known",
      sql`${table.contentType} in (${sql.raw(PROFILE_PICTURE_TYPES.map((type) => `'${type}'`).join(", "))})`,
    ),
    check(
      "profile_pictures_size_limit",
      sql`octet_length(${table.data}) between 1 and ${sql.raw(String(PROFILE_PICTURE_MAX_BYTES))}`,
    ),
  ],
);

export type ProfilePictureRow = typeof profilePictures.$inferSelect;

/**
 * Pictures in an event's or a group's gallery (issue #78): up to GALLERY_MAX each, one of them
 * the cover. The file itself is in picture storage (lib/pictures/store.ts) under `storage_key`.
 *
 * When the event or group is deleted the row stays with no owner, so the cleanup job
 * (sweepOrphanPictures) can delete the stored file before the row: a cascade would lose the key.
 */
export const galleryPictures = pgTable(
  "gallery_pictures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    groupId: uuid("group_id").references(() => groups.id, { onDelete: "set null" }),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    isCover: boolean("is_cover").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    uniqueIndex("gallery_pictures_storage_key_idx").on(table.storageKey),
    index("gallery_pictures_event_idx").on(table.eventId),
    index("gallery_pictures_group_idx").on(table.groupId),
    /** One cover per event and per group. */
    uniqueIndex("gallery_pictures_event_cover_idx").on(table.eventId).where(sql`${table.isCover}`),
    uniqueIndex("gallery_pictures_group_cover_idx").on(table.groupId).where(sql`${table.isCover}`),
    check("gallery_pictures_one_owner", sql`num_nonnulls(${table.eventId}, ${table.groupId}) <= 1`),
    check(
      "gallery_pictures_type_known",
      sql`${table.contentType} in (${sql.raw(GALLERY_PICTURE_TYPES.map((type) => `'${type}'`).join(", "))})`,
    ),
  ],
);

export type GalleryPictureRow = typeof galleryPictures.$inferSelect;

/**
 * Picture files kept in Postgres, for local development and tests only (PICTURE_STORAGE=database,
 * lib/pictures/store.ts). Deployed apps keep them in a storage bucket instead.
 */
export const storedPictureFiles = pgTable(
  "stored_picture_files",
  {
    key: text("key").primaryKey(),
    contentType: text("content_type").notNull(),
    data: bytes("data").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "stored_picture_files_size_limit",
      sql`octet_length(${table.data}) between 1 and ${sql.raw(String(GALLERY_PICTURE_MAX_BYTES))}`,
    ),
  ],
);

/**
 * A note a host sent everyone booked on their event (issue #60). Guests get it by email and as a
 * notification, and the event page shows the latest ones to people who booked.
 */
export const hostMessages = pgTable(
  "host_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Messages go with their event if the event is deleted. */
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Id of the host who sent it. */
    hostId: text("host_id").notNull().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("host_messages_event_created_idx").on(table.eventId, table.createdAt),
    check("host_messages_body_length", sql`char_length(${table.body}) between 1 and ${sql.raw(String(HOST_MESSAGE_MAX))}`),
  ],
);

export type HostMessageRow = typeof hostMessages.$inferSelect;

/** Something that happened to one of a person's events, shown under the header's bell. */
export const notifications = pgTable(
  "notifications",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** Id of the person being told (see events.organizerId). */
    userId: text("user_id").notNull().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: NOTIFICATION_KINDS }).notNull(),
    /** The event it's about. Notifications go with their event if the event is deleted. */
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
    /** When the person read it; null while it's new. */
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    index("notifications_user_created_idx").on(table.userId, table.createdAt),
    // Keeps the bell's unread count cheap however many old notifications someone has.
    index("notifications_user_unread_idx").on(table.userId).where(sql`${table.readAt} is null`),
    check(
      "notifications_kind_known",
      sql`${table.kind} in (${sql.raw(NOTIFICATION_KINDS.map((kind) => `'${kind}'`).join(", "))})`,
    ),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect;

/**
 * A signed-in person telling Meda an event looks wrong (issue #85): one per person per event.
 * `reporter_booked` says whether they held a confirmed booking when they reported; only those
 * count towards pausing sales. The host never learns who reported.
 */
export const eventReports = pgTable(
  "event_reports",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id")
      .notNull()
      .references(() => events.id, { onDelete: "cascade" }),
    /** Their id; null once the reporter deleted their account, so the report itself stays. */
    reporterId: text("reporter_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    reason: text("reason", { enum: REPORT_REASONS }).notNull(),
    note: text("note"),
    reporterBooked: boolean("reporter_booked").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    /** When an admin looked at it and found nothing wrong; dismissed reports stop counting. */
    dismissedAt: timestamp("dismissed_at", { withTimezone: true, mode: "date" }),
    dismissedBy: text("dismissed_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
  },
  (table) => [
    uniqueIndex("event_reports_event_reporter_idx").on(table.eventId, table.reporterId),
    index("event_reports_reporter_idx").on(table.reporterId, table.createdAt),
    check("event_reports_reason_known", sql`${table.reason} in (${sql.raw(REPORT_REASONS.map((reason) => `'${reason}'`).join(", "))})`),
    check("event_reports_note_length", sql`${table.note} is null or length(${table.note}) <= ${sql.raw(String(REPORT_NOTE_MAX))}`),
  ],
);

export type EventReportRow = typeof eventReports.$inferSelect;

/**
 * Everyone with an account: what they sign in with (docs/adr/0002). Better Auth reads and writes
 * this table (all but the role) and the three below it (lib/auth/create-auth.ts).
 */
export const users = pgTable("users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  /** Always lower case, so one address has one account. */
  email: text("email").notNull().unique(),
  /** True once they typed the code we emailed. Nobody can sign in before that. */
  emailVerified: boolean("email_verified").notNull().default(false),
  /** Address of their profile picture; null shows initials. */
  image: text("image"),
  /** Admins run Meda from /admin. Only `npm run admin` changes it; no page or action does. */
  role: text("role", { enum: ["user", "admin"] }).notNull().default("user"),
  /** Whether signing in also needs a code from their app (MED-44). An admin without it has no admin rights. */
  twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [check("users_name_not_blank", sql`length(trim(${table.name})) > 0`), check("users_role_known", sql`${table.role} in ('user', 'admin')`)]);

/**
 * The second step when signing in (MED-44). The secret and backup codes are encrypted with
 * BETTER_AUTH_SECRET. `verified` is false until the person typed a first code from their app.
 */
export const twoFactors = pgTable("two_factors", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().unique().references(() => users.id, { onDelete: "cascade" }),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  verified: boolean("verified").notNull().default(false),
  /** Wrong codes in a row, over all sign-ins; after ten, none are checked until `lockedUntil`. */
  failedVerificationCount: integer("failed_verification_count").notNull().default(0),
  lockedUntil: timestamp("locked_until", { withTimezone: true, mode: "date" }),
});

/** One row per signed-in browser, read on every request. Deleting the row signs that browser out. */
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    /** The admin's id while a Meda admin views Meda as this person (issue #80). */
    impersonatedBy: text("impersonated_by").references(() => users.id, { onDelete: "cascade" }),
    /** When the person last typed their password in this session, after signing in (MED-45, lib/auth/recent-password.ts). */
    passwordConfirmedAt: timestamp("password_confirmed_at", { withTimezone: true, mode: "date" }),
    /** A rough name for the device, such as "phone-chrome" (MED-43, lib/devices/names.ts). */
    device: text("device"),
    /** When it was last used, to within some minutes (lib/devices/queries.ts). */
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("sessions_user_idx").on(table.userId), index("sessions_impersonated_by_idx").on(table.impersonatedBy)],
);

/** How a person proves who they are: today always `credential`, an email and a hashed password. */
export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    providerId: text("provider_id").notNull(),
    /** The person's id at that provider; for `credential`, their Meda id. */
    accountId: text("account_id").notNull(),
    /** Salted scrypt hash, never the password. */
    password: text("password"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("accounts_provider_account_idx").on(table.providerId, table.accountId), index("accounts_user_idx").on(table.userId)],
);

/** Emailed codes waiting to be typed in: keyed hashes, with how many wrong tries each has had. */
export const verifications = pgTable(
  "verifications",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);

/**
 * How often someone tried a limited thing lately (lib/limits). `key` is a keyed hash of the limit
 * and of who tried, such as an email or a network address, so the table names nobody.
 */
export const limitCounts = pgTable(
  "limit_counts",
  {
    key: text("key").primaryKey(),
    tries: integer("tries").notNull(),
    resetsAt: timestamp("resets_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [check("limit_counts_positive", sql`${table.tries} > 0`), index("limit_counts_resets_idx").on(table.resetsAt)],
);

/**
 * Refused tries and changes that matter for an account's safety (MED-47, lib/security-log), kept 90
 * days. One row per hour, kind, limit and account. It never holds an email or a network address.
 */
export const securityEvents = pgTable(
  "security_events",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind", { enum: SECURITY_EVENTS }).notNull(),
    /** Which limit refused, for the kinds about one (lib/limits/rules.ts). */
    limit: text("limit_name").$type<AnyLimit>(),
    /** The account it is about, when Meda knows one. */
    userId: text("user_id").references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    /** The start of the hour it happened in. */
    hour: timestamp("hour", { withTimezone: true, mode: "date" }).notNull(),
    times: integer("times").notNull().default(1),
  },
  (table) => [
    // Without an account or limit it is still one row an hour, so nulls count as equal.
    unique("security_events_once_an_hour").on(table.kind, table.limit, table.userId, table.hour).nullsNotDistinct(),
    index("security_events_hour_idx").on(table.hour),
    index("security_events_user_idx").on(table.userId),
    check("security_events_limit_known", sql`(${table.limit} is not null) = (${table.kind} in ('refused', 'alerted'))`),
  ],
);

/**
 * What Meda keeps about a person besides their account. One row per person, once there is something
 * to keep. Names and emails are only in `users`.
 */
export const userProfiles = pgTable("user_profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  /**
   * Which version of the host terms they accepted, and when (issue #87, lib/hosts/terms.ts).
   * A paid event needs the current version; null until they accept.
   */
  hostTermsVersion: text("host_terms_version"),
  hostTermsAcceptedAt: timestamp("host_terms_accepted_at", { withTimezone: true, mode: "date" }),
});

/**
 * Accounts a Meda admin banned (issue #80). The row stops them signing in, hides their
 * upcoming events and says who banned them, when and why. Unbanning deletes the row. Deleted with their account.
 */
export const accountBans = pgTable(
  "account_bans",
  {
    /** The banned person. */
    userId: text("user_id").primaryKey().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    /** The admin. */
    bannedBy: text("banned_by").notNull(),
    bannedAt: timestamp("banned_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    check("account_bans_reason_length", sql`length(trim(${table.reason})) between 1 and ${sql.raw(String(ADMIN_REASON_MAX))}`),
  ],
);

export type AccountBanRow = typeof accountBans.$inferSelect;

/**
 * Every admin action, for the audit log (issue #80): who did what to which account, event or
 * group, when and why. `targetLabel` is the name or title at the time, so the log still reads
 * after the event or group is gone; it is cleared when the account it names is deleted.
 */
export const adminActions = pgTable(
  "admin_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    adminId: text("admin_id").notNull(),
    action: text("action", { enum: ADMIN_ACTIONS }).notNull(),
    targetKind: text("target_kind", { enum: ADMIN_TARGETS }).notNull(),
    targetId: text("target_id").notNull(),
    targetLabel: text("target_label"),
    reason: text("reason"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("admin_actions_created_idx").on(table.createdAt),
    index("admin_actions_target_idx").on(table.targetKind, table.targetId),
    check("admin_actions_action_known", sql`${table.action} in (${sql.raw(ADMIN_ACTIONS.map((a) => `'${a}'`).join(", "))})`),
    check("admin_actions_target_known", sql`${table.targetKind} in (${sql.raw(ADMIN_TARGETS.map((t) => `'${t}'`).join(", "))})`),
  ],
);

export type AdminActionRow = typeof adminActions.$inferSelect;

/**
 * Money Meda held for a host, once the event is over and Meda has decided what to do with it
 * (issue #82; statuses and reasons in lib/payouts/release.ts). One row per event. Before the
 * event ends there is no row: the manage screen works out the due date from the event.
 * `host_id` is cleared when the host deletes their account; the row stays as a money record.
 */
export const hostPayouts = pgTable(
  "host_payouts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    eventId: uuid("event_id").references(() => events.id, { onDelete: "set null" }),
    hostId: text("host_id").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    /** What Meda pays the host, after its fee, in santim; and the fee it kept. */
    /** A whole event's takings can pass integer's 2^31 santim, so event-level totals are bigint. */
    amountSantim: bigint("amount_santim", { mode: "number" }).notNull(),
    feeSantim: bigint("fee_santim", { mode: "number" }).notNull(),
    status: text("status", { enum: PAYOUT_STATUSES }).notNull(),
    reviewReason: text("review_reason", { enum: PAYOUT_REVIEW_REASONS }),
    dueAt: timestamp("due_at", { withTimezone: true, mode: "date" }).notNull(),
    /** Id of the admin who released or stopped a payout under review. */
    reviewedBy: text("reviewed_by").references((): AnyPgColumn => users.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    /** Meda's reference for the Chapa transfer, unique in Meda's Chapa account. */
    transferReference: text("transfer_reference"),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("host_payouts_event_idx").on(table.eventId),
    uniqueIndex("host_payouts_transfer_reference_idx").on(table.transferReference),
    index("host_payouts_status_idx").on(table.status),
    index("host_payouts_host_idx").on(table.hostId),
    check("host_payouts_amount_positive", sql`${table.amountSantim} > 0`),
    check("host_payouts_fee_not_negative", sql`${table.feeSantim} >= 0`),
    check("host_payouts_status_known", sql`${table.status} in (${sql.raw(PAYOUT_STATUSES.map((s) => `'${s}'`).join(", "))})`),
    check("host_payouts_review_has_reason", sql`${table.status} <> 'review' or ${table.reviewReason} is not null`),
  ],
);

export type HostPayoutRow = typeof hostPayouts.$inferSelect;

/** Global state; absent rows are disabled. Register through reviewed migrations, never through client input. */
export const featureFlags = pgTable("feature_flags", {
  key: text("key").primaryKey(),
  enabled: boolean("enabled").notNull().default(false),
  version: integer("version").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [check("feature_flag_version_nonnegative", sql`${table.version} >= 0`)]);

/** State and audit changes commit together; deleted actors become anonymous. */
export const featureFlagChanges = pgTable("feature_flag_changes", {
  id: uuid("id").primaryKey().defaultRandom(),
  key: text("key").notNull().references(() => featureFlags.key),
  actorId: text("actor_id").references(() => users.id, { onDelete: "set null" }),
  oldEnabled: boolean("old_enabled").notNull(),
  newEnabled: boolean("new_enabled").notNull(),
  version: integer("version").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [uniqueIndex("feature_flag_change_version_idx").on(table.key, table.version)]);

/** A fixed list of words as SQL literals, for check constraints. */
const oneOf = (words: readonly string[]) => sql.raw(words.map((word) => `'${word}'`).join(", "));

/**
 * Partners (MED-17): pitches and organizations a Meda admin set up after making a deal. The deal
 * is a flat fee they pay Meda outside the app; admins move `paid_until` by hand when it arrives.
 * A paused partner keeps its data but can't add to it.
 */
export const organizations = pgTable(
  "organizations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    /** What they pay Meda each period, in santim. */
    dealAmountSantim: integer("deal_amount_santim").notNull(),
    dealPeriod: text("deal_period", { enum: DEAL_PERIODS }).notNull(),
    /** The last day their payments cover, as a calendar day in Addis Ababa; null until they pay. */
    paidUntil: date("paid_until", { mode: "string" }),
    /** Admins' own notes on the deal. */
    notes: text("notes"),
    pausedAt: timestamp("paused_at", { withTimezone: true, mode: "date" }),
    /** Where the venue is (MED-60), set by its owner; all three or none. */
    area: text("area"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    /** Set by the app on every change, so a form opened before someone else's change is refused. */
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("organizations_name_not_blank", sql`length(trim(${table.name})) > 0`),
    check("organizations_place_whole", sql`num_nonnulls(${table.area}, ${table.latitude}, ${table.longitude}) in (0, 3)`),
    check("organizations_latitude_range", sql`${table.latitude} between -90 and 90`),
    check("organizations_longitude_range", sql`${table.longitude} between -180 and 180`),
    check("organizations_deal_amount_positive", sql`${table.dealAmountSantim} > 0`),
    check("organizations_deal_period_known", sql`${table.dealPeriod} in (${oneOf(DEAL_PERIODS)})`),
  ],
);

export type OrganizationRow = typeof organizations.$inferSelect;

/**
 * How far a new partner's owner is with setting it up (MED-76). Only what can't be worked out from the
 * partner's own rows is here: that it has a pitch or a place is never copied. No row until the owner
 * answers or skips the first step.
 */
export const organizationSetups = pgTable(
  "organization_setups",
  {
    organizationId: uuid("organization_id")
      .primaryKey()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** What they do, which decides the steps; null when they skipped the question. */
    offers: text("offers", { enum: PARTNER_OFFERS }),
    skippedSteps: text("skipped_steps", { enum: SETUP_STEPS }).array().notNull().default(sql`'{}'::text[]`),
    /** When they went through every step or put the rest off. From then on nothing sends them back. */
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "date" }),
    /** When the owner hid the list of what's left from the calendar (MED-81). Settings brings it back. */
    listHiddenAt: timestamp("list_hidden_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    check("organization_setups_offers_known", sql`${table.offers} in (${oneOf(PARTNER_OFFERS)})`),
    check("organization_setups_steps_known", sql`${table.skippedSteps} <@ array[${oneOf(SETUP_STEPS)}]::text[]`),
  ],
);

/**
 * A partner's recurring event (MED-53): when it repeats (lib/series/rules.ts) and what each new date
 * starts out as. Every date is a row in `events`, so bookings, payments and check-in work on it as on any event.
 */
export const eventSeries = pgTable(
  "event_series",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "restrict" }),
    repeats: text("repeats", { enum: SERIES_REPEATS }).notNull(),
    /** Weekly only: every this many weeks. */
    intervalWeeks: integer("interval_weeks"),
    /** 1 is Monday, 7 is Sunday. A monthly series has one. */
    weekdays: integer("weekdays").array().notNull(),
    /** Monthly only: which one of that weekday, 5 being the last. */
    monthWeek: integer("month_week"),
    /** Days and the time of day are in Addis Ababa. */
    startsOn: date("starts_on", { mode: "string" }).notNull(),
    /** At most one of these two; with neither, the series goes on until someone ends it. */
    endsOn: date("ends_on", { mode: "string" }),
    maxDates: integer("max_dates"),
    startTime: time("start_time", { precision: 0 }).notNull(),
    /** The rest is copied to each date, and means what it does on `events`. */
    title: text("title").notNull(),
    kind: text("kind").notNull(),
    venue: text("venue").notNull(),
    area: text("area").notNull(),
    latitude: doublePrecision("latitude").notNull(),
    longitude: doublePrecision("longitude").notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    priceSantim: integer("price_santim").notNull(),
    capacity: integer("capacity").notNull(),
    visibility: text("visibility", { enum: EVENT_VISIBILITIES }).notNull(),
    payment: text("payment", { enum: EVENT_PAYMENTS }).notNull(),
    spaceId: uuid("space_id"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("event_series_organization_idx").on(table.organizationId),
    foreignKey({ name: "event_series_space_fk", columns: [table.spaceId, table.organizationId], foreignColumns: [organizationSpaces.id, organizationSpaces.organizationId] }).onDelete("restrict"),
    check(
      "event_series_pattern_valid",
      sql`(case ${table.repeats}
        when 'weekly' then ${table.intervalWeeks} between 1 and ${sql.raw(String(SERIES_LIMITS.intervalMax))} and ${table.monthWeek} is null
        when 'monthly' then ${table.monthWeek} between 1 and 5 and ${table.intervalWeeks} is null and cardinality(${table.weekdays}) = 1
        else false end) is true`,
    ),
    check("event_series_weekdays_valid", sql`cardinality(${table.weekdays}) > 0 and ${table.weekdays} <@ array[1, 2, 3, 4, 5, 6, 7]`),
    check("event_series_one_end", sql`num_nonnulls(${table.endsOn}, ${table.maxDates}) <= 1`),
    check("event_series_max_dates_positive", sql`${table.maxDates} > 0`),
    check("event_series_visibility_valid", sql`${table.visibility} in (${oneOf(EVENT_VISIBILITIES)})`),
    check("event_series_payment_valid", sql`${table.payment} in (${oneOf(EVENT_PAYMENTS)}) and (${table.payment} = 'online' or ${table.priceSantim} > 0)`),
  ],
);

export type EventSeriesRow = typeof eventSeries.$inferSelect;

/**
 * "staff" is what everyone but the owner was before the roles (MED-64). The version before still
 * writes it while a new one starts, so it is stored as it is and read as "manager". The next
 * release turns the rows into "manager" and drops it (MED-88).
 */
const STORED_ROLES = [...ORGANIZATION_ROLES, "staff"];
const organizationRole = customType<{ data: OrganizationRole; driverData: string }>({
  dataType: () => "text",
  fromDriver: (stored) => (stored === "staff" ? "manager" : (stored as OrganizationRole)),
});

/** Who runs a partner. An account belongs to one partner at most, so its workspace is never ambiguous. */
export const organizationMembers = pgTable(
  "organization_members",
  {
    /** Their id in `users`. */
    userId: text("user_id").primaryKey().references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    role: organizationRole("role").notNull(),
    /** Whether the owner lets this manager see the reports (MED-64). The other roles always do or never do. */
    seesReports: boolean("sees_reports").notNull().default(false),
    joinedAt: timestamp("joined_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("organization_members_organization_idx").on(table.organizationId),
    check("organization_members_role_known", sql`${table.role} in (${oneOf(STORED_ROLES)})`),
    check("organization_members_reports_managers", sql`not ${table.seesReports} or ${table.role} = 'manager'`),
  ],
);

/**
 * Invites waiting to be accepted. Deleted once accepted. Only a hash of the emailed code is kept,
 * and accepting also needs an account with the invited, confirmed address.
 */
export const organizationInvites = pgTable(
  "organization_invites",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Lowercase. */
    email: text("email").notNull(),
    role: organizationRole("role").notNull(),
    /** Whether the owner lets this manager see the reports (MED-64). The other roles always do or never do. */
    seesReports: boolean("sees_reports").notNull().default(false),
    codeHash: text("code_hash").notNull(),
    /** When this address was first invited. An account older than this isn't a partner account. */
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [
    uniqueIndex("organization_invites_email_idx").on(table.email),
    uniqueIndex("organization_invites_code_idx").on(table.codeHash),
    index("organization_invites_organization_idx").on(table.organizationId),
    check("organization_invites_email_lowercase", sql`${table.email} = lower(${table.email})`),
    check("organization_invites_role_known", sql`${table.role} in (${oneOf(STORED_ROLES)})`),
    check("organization_invites_reports_managers", sql`not ${table.seesReports} or ${table.role} = 'manager'`),
  ],
);

export type OrganizationInviteRow = typeof organizationInvites.$inferSelect;

/** Named so a duplicate phone number can be told apart from other errors (lib/organizations/contacts.ts). */
export const CONTACT_PHONE_UNIQUE_INDEX = "organization_contacts_phone_idx";

/**
 * A partner's own guests (MED-34): people its team books by hand, who may have no Meda account. They
 * belong to the partner, not to whoever typed them in, and nobody outside it sees them.
 */
export const organizationContacts = pgTable(
  "organization_contacts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    /** Null once the partner erased who this was (MED-36): every other detail is then null too, and only their bookings are left. */
    name: text("name"),
    /** With the country code and no spaces (lib/people/phone.ts), so one number is one guest. */
    phone: text("phone"),
    email: text("email"),
    /** What the partner's team wants to remember about them. */
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex(CONTACT_PHONE_UNIQUE_INDEX).on(table.organizationId, table.phone),
    check("organization_contacts_name_not_blank", sql`length(trim(${table.name})) > 0`),
    check("organization_contacts_erased_whole", sql`${table.name} is not null or (${table.phone} is null and ${table.email} is null and ${table.notes} is null)`),
    check("organization_contacts_phone_format", sql`${table.phone} ~ '^\\+[0-9]{8,15}$'`),
  ],
);

export type OrganizationContactRow = typeof organizationContacts.$inferSelect;

/**
 * What a partner's team wants to remember about an event (MED-57). A table of its own, so a query that
 * reads `events` for guests can never carry it along. An emptied note loses its row.
 */
export const eventNotes = pgTable(
  "event_notes",
  {
    eventId: uuid("event_id")
      .primaryKey()
      .references(() => events.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    /** Who last saved it; null once their account is deleted. */
    updatedBy: text("updated_by").references(() => users.id, { onDelete: "set null" }),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [check("event_notes_body_not_blank", sql`length(trim(${table.body})) > 0`)],
);

export type EventNoteRow = typeof eventNotes.$inferSelect;

export const SPACE_NAME_UNIQUE_INDEX = "organization_spaces_name_idx";

/**
 * A partner's pitches and rooms (MED-58). One it no longer uses is retired, never deleted, so past events
 * still say where they were.
 */
export const organizationSpaces = pgTable(
  "organization_spaces",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** What an hour on it costs, in santim (MED-60); null until the owner sets it. */
    hourlyRateSantim: integer("hourly_rate_santim"),
    retiredAt: timestamp("retired_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex(SPACE_NAME_UNIQUE_INDEX).on(table.organizationId, sql`lower(${table.name})`),
    unique("organization_spaces_partner_key").on(table.id, table.organizationId),
    check("organization_spaces_name_not_blank", sql`length(trim(${table.name})) > 0`),
    check("organization_spaces_rate_positive", sql`${table.hourlyRateSantim} > 0`),
  ],
);

export type OrganizationSpaceRow = typeof organizationSpaces.$inferSelect;

/** When a pitch opens and closes on a weekday (MED-60). A day without a row is closed, and a pitch without any row has no hours set. */
export const spaceHours = pgTable(
  "space_hours",
  {
    spaceId: uuid("space_id")
      .notNull()
      .references(() => organizationSpaces.id, { onDelete: "cascade" }),
    /** Monday is 1. */
    weekday: integer("weekday").notNull(),
    /** Minutes after midnight in Addis Ababa; 1440 closes at midnight. */
    opensMinute: integer("opens_minute").notNull(),
    closesMinute: integer("closes_minute").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.spaceId, table.weekday] }),
    check("space_hours_weekday_valid", sql`${table.weekday} between 1 and 7`),
    check("space_hours_open_before_close", sql`0 <= ${table.opensMinute} and ${table.opensMinute} < ${table.closesMinute} and ${table.closesMinute} <= 1440`),
  ],
);

export type SpaceHoursRow = typeof spaceHours.$inferSelect;

/** A stretch when a pitch can't be used, such as for maintenance (MED-60). Never overlaps an event on it, or another closure. */
export const spaceClosures = pgTable(
  "space_closures",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    spaceId: uuid("space_id")
      .notNull()
      .references(() => organizationSpaces.id, { onDelete: "cascade" }),
    /** What for, in the owner's words. */
    reason: text("reason").notNull(),
    startsAt: timestamp("starts_at", { withTimezone: true, mode: "date" }).notNull(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("space_closures_space_idx").on(table.spaceId, table.startsAt),
    check("space_closures_reason_not_blank", sql`length(trim(${table.reason})) > 0`),
    check("space_closures_start_before_end", sql`${table.startsAt} < ${table.endsAt}`),
  ],
);

export type SpaceClosureRow = typeof spaceClosures.$inferSelect;

/**
 * What a partner spent, and earned outside its bookings (MED-62), as its owner wrote it down. One
 * removed keeps its row, so there is always a record of who said what.
 */
export const moneyEntries = pgTable(
  "money_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    organizationId: uuid("organization_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    kind: text("kind", { enum: MONEY_KINDS }).notNull(),
    category: text("category", { enum: ALL_MONEY_CATEGORIES }).notNull(),
    amountSantim: bigint("amount_santim", { mode: "number" }).notNull(),
    method: text("method", { enum: DIRECT_PAYMENT_METHODS }).notNull(),
    /** The day it was paid, in Addis Ababa. */
    day: date("day", { mode: "string" }).notNull(),
    /** The pitch it was for; null when it was for the whole venue. */
    spaceId: uuid("space_id"),
    note: text("note"),
    /** User id of who wrote it down; null once their account is deleted. */
    recordedBy: text("recorded_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    removedAt: timestamp("removed_at", { withTimezone: true, mode: "date" }),
    removedBy: text("removed_by").references(() => users.id, { onDelete: "set null" }),
  },
  (table) => [
    index("money_entries_partner_idx").on(table.organizationId, table.day),
    // The pitch is always one of the same partner's.
    foreignKey({ name: "money_entries_space_fk", columns: [table.spaceId, table.organizationId], foreignColumns: [organizationSpaces.id, organizationSpaces.organizationId] }),
    check("money_entries_amount_positive", sql`${table.amountSantim} > 0`),
    check("money_entries_method_known", sql`${table.method} in (${sql.raw(DIRECT_PAYMENT_METHODS.map((method) => `'${method}'`).join(", "))})`),
    check(
      "money_entries_category_of_kind",
      sql.raw(MONEY_KINDS.map((kind) => `(kind = '${kind}' and category in (${MONEY_CATEGORIES[kind].map((category) => `'${category}'`).join(", ")}))`).join(" or ")),
    ),
  ],
);

export type MoneyEntryRow = typeof moneyEntries.$inferSelect;

/** Who in a partner's team made, changed or cancelled a booking (MED-62). Only what they did by hand: a guest's own booking has no rows. */
export const bookingChanges = pgTable(
  "booking_changes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    bookingId: uuid("booking_id")
      .notNull()
      .references(() => bookings.id, { onDelete: "cascade" }),
    action: text("action", { enum: BOOKING_CHANGES }).notNull(),
    /** What the change replaced; null when nothing was. Never holds anything about the guest. */
    was: jsonb("was").$type<BookingWas>(),
    changedBy: text("changed_by").references(() => users.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("booking_changes_booking_idx").on(table.bookingId, table.createdAt),
    check("booking_changes_action_known", sql`${table.action} in (${sql.raw(BOOKING_CHANGES.map((action) => `'${action}'`).join(", "))})`),
  ],
);
