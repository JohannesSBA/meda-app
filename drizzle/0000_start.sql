CREATE TABLE "account_bans" (
	"user_id" text PRIMARY KEY NOT NULL,
	"reason" text NOT NULL,
	"banned_by" text NOT NULL,
	"banned_at" timestamp with time zone NOT NULL,
	CONSTRAINT "account_bans_reason_length" CHECK (length(trim("account_bans"."reason")) between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "accounts" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"account_id" text NOT NULL,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_id" text NOT NULL,
	"action" text NOT NULL,
	"target_kind" text NOT NULL,
	"target_id" text NOT NULL,
	"target_label" text,
	"reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_actions_action_known" CHECK ("admin_actions"."action" in ('ban', 'unban', 'delete_account', 'delete_event', 'verify_group', 'unverify_group', 'impersonate_start', 'impersonate_stop', 'release_payout', 'stop_payout', 'lift_host_caps', 'restore_host_caps', 'approve_split_payouts', 'revoke_split_payouts', 'dismiss_reports', 'clear_review', 'create_partner', 'edit_partner', 'record_partner_payment', 'pause_partner', 'resume_partner', 'invite_partner_owner')),
	CONSTRAINT "admin_actions_target_known" CHECK ("admin_actions"."target_kind" in ('account', 'event', 'group', 'organization'))
);
--> statement-breakpoint
CREATE TABLE "booking_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"action" text NOT NULL,
	"was" jsonb,
	"changed_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_changes_action_known" CHECK ("booking_changes"."action" in ('booked', 'changed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "bookings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"user_id" text,
	"contact_id" uuid,
	"spots" integer NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"hold_expires_at" timestamp with time zone,
	"cancelled_at" timestamp with time zone,
	"checked_in_at" timestamp with time zone,
	"check_in_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bookings_one_guest" CHECK (num_nonnulls("bookings"."user_id", "bookings"."contact_id") = 1),
	CONSTRAINT "bookings_spots_positive" CHECK ("bookings"."spots" > 0),
	CONSTRAINT "bookings_status_known" CHECK ("bookings"."status" in ('pending', 'confirmed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "check_in_problems" (
	"id" uuid PRIMARY KEY NOT NULL,
	"event_id" uuid NOT NULL,
	"booking_id" uuid,
	"reason" text NOT NULL,
	"arrived_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "check_in_problems_reason_known" CHECK ("check_in_problems"."reason" in ('already-in', 'not-found', 'other-event', 'not-confirmed', 'bad-code'))
);
--> statement-breakpoint
CREATE TABLE "direct_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"booking_id" uuid,
	"amount_santim" bigint NOT NULL,
	"method" text NOT NULL,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"undone_at" timestamp with time zone,
	"undone_by" text,
	CONSTRAINT "direct_payments_amount_positive" CHECK ("direct_payments"."amount_santim" > 0),
	CONSTRAINT "direct_payments_method_known" CHECK ("direct_payments"."method" in ('cash', 'bank_transfer', 'mobile_money', 'other'))
);
--> statement-breakpoint
CREATE TABLE "event_notes" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"body" text NOT NULL,
	"updated_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_notes_body_not_blank" CHECK (length(trim("event_notes"."body")) > 0)
);
--> statement-breakpoint
CREATE TABLE "event_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"reporter_id" text,
	"reason" text NOT NULL,
	"note" text,
	"reporter_booked" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"dismissed_at" timestamp with time zone,
	"dismissed_by" text,
	CONSTRAINT "event_reports_reason_known" CHECK ("event_reports"."reason" in ('fake', 'host-no-show', 'wrong-details', 'unsafe', 'other')),
	CONSTRAINT "event_reports_note_length" CHECK ("event_reports"."note" is null or length("event_reports"."note") <= 500)
);
--> statement-breakpoint
CREATE TABLE "event_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"repeats" text NOT NULL,
	"interval_weeks" integer,
	"weekdays" integer[] NOT NULL,
	"month_week" integer,
	"starts_on" date NOT NULL,
	"ends_on" date,
	"max_dates" integer,
	"start_time" time(0) NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"venue" text NOT NULL,
	"area" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"duration_minutes" integer NOT NULL,
	"price_santim" integer NOT NULL,
	"capacity" integer NOT NULL,
	"visibility" text NOT NULL,
	"payment" text NOT NULL,
	"space_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_series_pattern_valid" CHECK ((case "event_series"."repeats"
        when 'weekly' then "event_series"."interval_weeks" between 1 and 4 and "event_series"."month_week" is null
        when 'monthly' then "event_series"."month_week" between 1 and 5 and "event_series"."interval_weeks" is null and cardinality("event_series"."weekdays") = 1
        else false end) is true),
	CONSTRAINT "event_series_weekdays_valid" CHECK (cardinality("event_series"."weekdays") > 0 and "event_series"."weekdays" <@ array[1, 2, 3, 4, 5, 6, 7]),
	CONSTRAINT "event_series_one_end" CHECK (num_nonnulls("event_series"."ends_on", "event_series"."max_dates") <= 1),
	CONSTRAINT "event_series_max_dates_positive" CHECK ("event_series"."max_dates" > 0),
	CONSTRAINT "event_series_visibility_valid" CHECK ("event_series"."visibility" in ('private', 'link', 'public')),
	CONSTRAINT "event_series_payment_valid" CHECK ("event_series"."payment" in ('online', 'direct') and ("event_series"."payment" = 'online' or "event_series"."price_santim" > 0))
);
--> statement-breakpoint
CREATE TABLE "events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"kind" text NOT NULL,
	"venue" text NOT NULL,
	"area" text NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"duration_minutes" integer NOT NULL,
	"price_santim" integer NOT NULL,
	"capacity" integer NOT NULL,
	"organizer_id" text,
	"organization_id" uuid,
	"visibility" text DEFAULT 'public' NOT NULL,
	"payment" text DEFAULT 'online' NOT NULL,
	"cancelled_at" timestamp with time zone,
	"group_id" uuid,
	"members_only" boolean DEFAULT false NOT NULL,
	"sales_paused_at" timestamp with time zone,
	"review_held_at" timestamp with time zone,
	"banned_host_left_at" timestamp with time zone,
	"review_flags" text[] DEFAULT '{}'::text[] NOT NULL,
	"space_id" uuid,
	"is_rental" boolean DEFAULT false NOT NULL,
	"series_id" uuid,
	"series_date" date,
	"series_edited_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "events_space_needs_partner" CHECK ("events"."space_id" is null or "events"."organization_id" is not null),
	CONSTRAINT "events_series_whole" CHECK (("events"."series_id" is null) = ("events"."series_date" is null)),
	CONSTRAINT "events_series_edited_needs_series" CHECK ("events"."series_edited_at" is null or "events"."series_id" is not null),
	CONSTRAINT "events_series_needs_partner" CHECK ("events"."series_id" is null or "events"."organization_id" is not null),
	CONSTRAINT "events_rental_shape" CHECK (not "events"."is_rental" or ("events"."space_id" is not null and "events"."visibility" = 'private' and "events"."capacity" = 1 and "events"."series_id" is null)),
	CONSTRAINT "events_visibility_valid" CHECK ("events"."visibility" in ('private', 'link', 'public')),
	CONSTRAINT "events_hidden_needs_partner" CHECK ("events"."visibility" = 'public' or "events"."organization_id" is not null),
	CONSTRAINT "events_payment_valid" CHECK ("events"."payment" in ('online', 'direct')),
	CONSTRAINT "events_direct_needs_partner_and_price" CHECK ("events"."payment" = 'online' or ("events"."organization_id" is not null and "events"."price_santim" > 0)),
	CONSTRAINT "events_title_not_blank" CHECK (length(trim("events"."title")) > 0),
	CONSTRAINT "events_duration_positive" CHECK ("events"."duration_minutes" > 0),
	CONSTRAINT "events_price_not_negative" CHECK ("events"."price_santim" >= 0),
	CONSTRAINT "events_capacity_positive" CHECK ("events"."capacity" > 0),
	CONSTRAINT "events_latitude_range" CHECK ("events"."latitude" between -90 and 90),
	CONSTRAINT "events_longitude_range" CHECK ("events"."longitude" between -180 and 180)
);
--> statement-breakpoint
CREATE TABLE "feature_flag_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"key" text NOT NULL,
	"actor_id" text,
	"old_enabled" boolean NOT NULL,
	"new_enabled" boolean NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feature_flags" (
	"key" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feature_flag_version_nonnegative" CHECK ("feature_flags"."version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "gallery_pictures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid,
	"group_id" uuid,
	"storage_key" text NOT NULL,
	"content_type" text NOT NULL,
	"is_cover" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gallery_pictures_one_owner" CHECK (num_nonnulls("gallery_pictures"."event_id", "gallery_pictures"."group_id") <= 1),
	CONSTRAINT "gallery_pictures_type_known" CHECK ("gallery_pictures"."content_type" in ('image/jpeg', 'image/png', 'image/webp'))
);
--> statement-breakpoint
CREATE TABLE "group_members" (
	"group_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "group_members_group_id_user_id_pk" PRIMARY KEY("group_id","user_id"),
	CONSTRAINT "group_members_role_known" CHECK ("group_members"."role" in ('organizer', 'member'))
);
--> statement-breakpoint
CREATE TABLE "groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"area" text DEFAULT '' NOT NULL,
	"created_by" text NOT NULL,
	"invite_code" text DEFAULT replace(gen_random_uuid()::text, '-', '') NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	"verified_by" text,
	CONSTRAINT "groups_verified_by_needs_verified_at" CHECK ("groups"."verified_by" is null or "groups"."verified_at" is not null),
	CONSTRAINT "groups_name_not_blank" CHECK (length(trim("groups"."name")) > 0),
	CONSTRAINT "groups_kind_known" CHECK ("groups"."kind" in ('team', 'pickup', 'club'))
);
--> statement-breakpoint
CREATE TABLE "host_limits" (
	"user_id" text PRIMARY KEY NOT NULL,
	"caps_lifted_at" timestamp with time zone,
	"caps_lifted_by" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "host_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid NOT NULL,
	"host_id" text NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "host_messages_body_length" CHECK (char_length("host_messages"."body") between 1 and 500)
);
--> statement-breakpoint
CREATE TABLE "host_payout_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"chapa_subaccount_id" text NOT NULL,
	"bank_code" text NOT NULL,
	"bank_name" text NOT NULL,
	"account_name" text NOT NULL,
	"account_last4" text NOT NULL,
	"split_approved_at" timestamp with time zone,
	"split_approved_by" text,
	"replaced_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "host_payouts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"event_id" uuid,
	"host_id" text,
	"amount_santim" bigint NOT NULL,
	"fee_santim" bigint NOT NULL,
	"status" text NOT NULL,
	"review_reason" text,
	"due_at" timestamp with time zone NOT NULL,
	"reviewed_by" text,
	"reviewed_at" timestamp with time zone,
	"transfer_reference" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "host_payouts_amount_positive" CHECK ("host_payouts"."amount_santim" > 0),
	CONSTRAINT "host_payouts_fee_not_negative" CHECK ("host_payouts"."fee_santim" >= 0),
	CONSTRAINT "host_payouts_status_known" CHECK ("host_payouts"."status" in ('review', 'due', 'sending', 'paid', 'failed', 'cancelled')),
	CONSTRAINT "host_payouts_review_has_reason" CHECK ("host_payouts"."status" <> 'review' or "host_payouts"."review_reason" is not null)
);
--> statement-breakpoint
CREATE TABLE "limit_counts" (
	"key" text PRIMARY KEY NOT NULL,
	"tries" integer NOT NULL,
	"resets_at" timestamp with time zone NOT NULL,
	CONSTRAINT "limit_counts_positive" CHECK ("limit_counts"."tries" > 0)
);
--> statement-breakpoint
CREATE TABLE "money_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"category" text NOT NULL,
	"amount_santim" bigint NOT NULL,
	"method" text NOT NULL,
	"day" date NOT NULL,
	"space_id" uuid,
	"note" text,
	"recorded_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"removed_at" timestamp with time zone,
	"removed_by" text,
	CONSTRAINT "money_entries_amount_positive" CHECK ("money_entries"."amount_santim" > 0),
	CONSTRAINT "money_entries_method_known" CHECK ("money_entries"."method" in ('cash', 'bank_transfer', 'mobile_money', 'other')),
	CONSTRAINT "money_entries_category_of_kind" CHECK ((kind = 'expense' and category in ('salaries', 'electricity', 'water', 'maintenance', 'equipment', 'cleaning', 'marketing', 'other')) or (kind = 'income' and category in ('equipment_rental', 'tournaments', 'football_events', 'other')))
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"event_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "notifications_kind_known" CHECK ("notifications"."kind" in ('booking_confirmed', 'payment_received', 'event_changed', 'event_cancelled', 'group_game', 'host_message', 'hold_expired', 'sales_paused', 'sales_resumed', 'event_in_review', 'event_review_cleared'))
);
--> statement-breakpoint
CREATE TABLE "organization_contacts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text,
	"phone" text,
	"email" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_contacts_name_not_blank" CHECK (length(trim("organization_contacts"."name")) > 0),
	CONSTRAINT "organization_contacts_erased_whole" CHECK ("organization_contacts"."name" is not null or ("organization_contacts"."phone" is null and "organization_contacts"."email" is null and "organization_contacts"."notes" is null)),
	CONSTRAINT "organization_contacts_phone_format" CHECK ("organization_contacts"."phone" ~ '^\+[0-9]{8,15}$')
);
--> statement-breakpoint
CREATE TABLE "organization_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" text NOT NULL,
	"sees_reports" boolean DEFAULT false NOT NULL,
	"code_hash" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "organization_invites_email_lowercase" CHECK ("organization_invites"."email" = lower("organization_invites"."email")),
	CONSTRAINT "organization_invites_role_known" CHECK ("organization_invites"."role" in ('owner', 'manager', 'receptionist', 'accountant', 'staff')),
	CONSTRAINT "organization_invites_reports_managers" CHECK (not "organization_invites"."sees_reports" or "organization_invites"."role" = 'manager')
);
--> statement-breakpoint
CREATE TABLE "organization_members" (
	"user_id" text PRIMARY KEY NOT NULL,
	"organization_id" uuid NOT NULL,
	"role" text NOT NULL,
	"sees_reports" boolean DEFAULT false NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_members_role_known" CHECK ("organization_members"."role" in ('owner', 'manager', 'receptionist', 'accountant', 'staff')),
	CONSTRAINT "organization_members_reports_managers" CHECK (not "organization_members"."sees_reports" or "organization_members"."role" = 'manager')
);
--> statement-breakpoint
CREATE TABLE "organization_setups" (
	"organization_id" uuid PRIMARY KEY NOT NULL,
	"offers" text,
	"skipped_steps" text[] DEFAULT '{}'::text[] NOT NULL,
	"closed_at" timestamp with time zone,
	"list_hidden_at" timestamp with time zone,
	CONSTRAINT "organization_setups_offers_known" CHECK ("organization_setups"."offers" in ('pitches', 'events', 'both')),
	CONSTRAINT "organization_setups_steps_known" CHECK ("organization_setups"."skipped_steps" <@ array['welcome', 'pitches', 'place', 'team', 'first']::text[])
);
--> statement-breakpoint
CREATE TABLE "organization_spaces" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"organization_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hourly_rate_santim" integer,
	"retired_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organization_spaces_partner_key" UNIQUE("id","organization_id"),
	CONSTRAINT "organization_spaces_name_not_blank" CHECK (length(trim("organization_spaces"."name")) > 0),
	CONSTRAINT "organization_spaces_rate_positive" CHECK ("organization_spaces"."hourly_rate_santim" > 0)
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"deal_amount_santim" integer NOT NULL,
	"deal_period" text NOT NULL,
	"paid_until" date,
	"notes" text,
	"paused_at" timestamp with time zone,
	"area" text,
	"latitude" double precision,
	"longitude" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "organizations_name_not_blank" CHECK (length(trim("organizations"."name")) > 0),
	CONSTRAINT "organizations_place_whole" CHECK (num_nonnulls("organizations"."area", "organizations"."latitude", "organizations"."longitude") in (0, 3)),
	CONSTRAINT "organizations_latitude_range" CHECK ("organizations"."latitude" between -90 and 90),
	CONSTRAINT "organizations_longitude_range" CHECK ("organizations"."longitude" between -180 and 180),
	CONSTRAINT "organizations_deal_amount_positive" CHECK ("organizations"."deal_amount_santim" > 0),
	CONSTRAINT "organizations_deal_period_known" CHECK ("organizations"."deal_period" in ('month', 'year'))
);
--> statement-breakpoint
CREATE TABLE "payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tx_ref" text NOT NULL,
	"booking_id" uuid,
	"event_id" uuid,
	"user_id" text,
	"payer_email" text,
	"amount_santim" integer NOT NULL,
	"spots" integer NOT NULL,
	"currency" text DEFAULT 'ETB' NOT NULL,
	"status" text DEFAULT 'initialized' NOT NULL,
	"checkout_url" text,
	"chapa_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"verified_at" timestamp with time zone,
	"refund_reference" text,
	"refund_method" text,
	"refunded_by" text,
	"refund_requested_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"payout_subaccount_id" text,
	"meda_fee_santim" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "payments_refund_method_known" CHECK ("payments"."refund_method" is null or "payments"."refund_method" in ('chapa', 'manual')),
	CONSTRAINT "payments_amount_positive" CHECK ("payments"."amount_santim" > 0),
	CONSTRAINT "payments_status_known" CHECK ("payments"."status" in ('initialized', 'paid', 'failed', 'refund_due', 'refund_pending', 'refunded'))
);
--> statement-breakpoint
CREATE TABLE "profile_pictures" (
	"user_id" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "profile_pictures_type_known" CHECK ("profile_pictures"."content_type" in ('image/jpeg', 'image/png', 'image/webp')),
	CONSTRAINT "profile_pictures_size_limit" CHECK (octet_length("profile_pictures"."data") between 1 and 200000)
);
--> statement-breakpoint
CREATE TABLE "security_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"limit_name" text,
	"user_id" text,
	"hour" timestamp with time zone NOT NULL,
	"times" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "security_events_once_an_hour" UNIQUE NULLS NOT DISTINCT("kind","limit_name","user_id","hour"),
	CONSTRAINT "security_events_limit_known" CHECK (("security_events"."limit_name" is not null) = ("security_events"."kind" in ('refused', 'alerted')))
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"user_id" text NOT NULL,
	"impersonated_by" text,
	"password_confirmed_at" timestamp with time zone,
	"device" text,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "space_closures" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"space_id" uuid NOT NULL,
	"reason" text NOT NULL,
	"starts_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "space_closures_reason_not_blank" CHECK (length(trim("space_closures"."reason")) > 0),
	CONSTRAINT "space_closures_start_before_end" CHECK ("space_closures"."starts_at" < "space_closures"."ends_at")
);
--> statement-breakpoint
CREATE TABLE "space_hours" (
	"space_id" uuid NOT NULL,
	"weekday" integer NOT NULL,
	"opens_minute" integer NOT NULL,
	"closes_minute" integer NOT NULL,
	CONSTRAINT "space_hours_space_id_weekday_pk" PRIMARY KEY("space_id","weekday"),
	CONSTRAINT "space_hours_weekday_valid" CHECK ("space_hours"."weekday" between 1 and 7),
	CONSTRAINT "space_hours_open_before_close" CHECK (0 <= "space_hours"."opens_minute" and "space_hours"."opens_minute" < "space_hours"."closes_minute" and "space_hours"."closes_minute" <= 1440)
);
--> statement-breakpoint
CREATE TABLE "stored_picture_files" (
	"key" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_picture_files_size_limit" CHECK (octet_length("stored_picture_files"."data") between 1 and 1500000)
);
--> statement-breakpoint
CREATE TABLE "two_factors" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"failed_verification_count" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	CONSTRAINT "two_factors_user_id_unique" UNIQUE("user_id")
);
--> statement-breakpoint
CREATE TABLE "user_profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"host_terms_version" text,
	"host_terms_accepted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"role" text DEFAULT 'user' NOT NULL,
	"two_factor_enabled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_name_not_blank" CHECK (length(trim("users"."name")) > 0),
	CONSTRAINT "users_role_known" CHECK ("users"."role" in ('user', 'admin'))
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account_bans" ADD CONSTRAINT "account_bans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_changes" ADD CONSTRAINT "booking_changes_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "booking_changes" ADD CONSTRAINT "booking_changes_changed_by_users_id_fk" FOREIGN KEY ("changed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_contact_id_organization_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."organization_contacts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_in_problems" ADD CONSTRAINT "check_in_problems_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "check_in_problems" ADD CONSTRAINT "check_in_problems_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "direct_payments" ADD CONSTRAINT "direct_payments_undone_by_users_id_fk" FOREIGN KEY ("undone_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_notes" ADD CONSTRAINT "event_notes_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_notes" ADD CONSTRAINT "event_notes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_reporter_id_users_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_reports" ADD CONSTRAINT "event_reports_dismissed_by_users_id_fk" FOREIGN KEY ("dismissed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event_series" ADD CONSTRAINT "event_series_space_fk" FOREIGN KEY ("space_id","organization_id") REFERENCES "public"."organization_spaces"("id","organization_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_series_id_event_series_id_fk" FOREIGN KEY ("series_id") REFERENCES "public"."event_series"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "events" ADD CONSTRAINT "events_space_fk" FOREIGN KEY ("space_id","organization_id") REFERENCES "public"."organization_spaces"("id","organization_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feature_flag_changes" ADD CONSTRAINT "feature_flag_changes_key_feature_flags_key_fk" FOREIGN KEY ("key") REFERENCES "public"."feature_flags"("key") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feature_flag_changes" ADD CONSTRAINT "feature_flag_changes_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_pictures" ADD CONSTRAINT "gallery_pictures_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_pictures" ADD CONSTRAINT "gallery_pictures_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_verified_by_users_id_fk" FOREIGN KEY ("verified_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_limits" ADD CONSTRAINT "host_limits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_messages" ADD CONSTRAINT "host_messages_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_messages" ADD CONSTRAINT "host_messages_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_payout_accounts" ADD CONSTRAINT "host_payout_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_payouts" ADD CONSTRAINT "host_payouts_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_payouts" ADD CONSTRAINT "host_payouts_host_id_users_id_fk" FOREIGN KEY ("host_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "host_payouts" ADD CONSTRAINT "host_payouts_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_recorded_by_users_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_removed_by_users_id_fk" FOREIGN KEY ("removed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "money_entries" ADD CONSTRAINT "money_entries_space_fk" FOREIGN KEY ("space_id","organization_id") REFERENCES "public"."organization_spaces"("id","organization_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_contacts" ADD CONSTRAINT "organization_contacts_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_invites" ADD CONSTRAINT "organization_invites_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_setups" ADD CONSTRAINT "organization_setups_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_spaces" ADD CONSTRAINT "organization_spaces_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profile_pictures" ADD CONSTRAINT "profile_pictures_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "security_events" ADD CONSTRAINT "security_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_impersonated_by_users_id_fk" FOREIGN KEY ("impersonated_by") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_closures" ADD CONSTRAINT "space_closures_space_id_organization_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."organization_spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_hours" ADD CONSTRAINT "space_hours_space_id_organization_spaces_id_fk" FOREIGN KEY ("space_id") REFERENCES "public"."organization_spaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factors" ADD CONSTRAINT "two_factors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_provider_account_idx" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "accounts_user_idx" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "admin_actions_created_idx" ON "admin_actions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_actions_target_idx" ON "admin_actions" USING btree ("target_kind","target_id");--> statement-breakpoint
CREATE INDEX "booking_changes_booking_idx" ON "booking_changes" USING btree ("booking_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_event_user_idx" ON "bookings" USING btree ("event_id","user_id");--> statement-breakpoint
CREATE INDEX "bookings_user_idx" ON "bookings" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "bookings_event_contact_idx" ON "bookings" USING btree ("event_id","contact_id");--> statement-breakpoint
CREATE INDEX "bookings_contact_idx" ON "bookings" USING btree ("contact_id");--> statement-breakpoint
CREATE INDEX "check_in_problems_event_idx" ON "check_in_problems" USING btree ("event_id","arrived_at");--> statement-breakpoint
CREATE INDEX "direct_payments_standing_idx" ON "direct_payments" USING btree ("booking_id") WHERE "direct_payments"."undone_at" is null;--> statement-breakpoint
CREATE INDEX "direct_payments_event_idx" ON "direct_payments" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "event_reports_event_reporter_idx" ON "event_reports" USING btree ("event_id","reporter_id");--> statement-breakpoint
CREATE INDEX "event_reports_reporter_idx" ON "event_reports" USING btree ("reporter_id","created_at");--> statement-breakpoint
CREATE INDEX "event_series_organization_idx" ON "event_series" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "events_starts_at_idx" ON "events" USING btree ("starts_at");--> statement-breakpoint
CREATE INDEX "events_group_idx" ON "events" USING btree ("group_id","starts_at");--> statement-breakpoint
CREATE INDEX "events_location_idx" ON "events" USING btree ("latitude","longitude");--> statement-breakpoint
CREATE INDEX "events_organizer_idx" ON "events" USING btree ("organizer_id","starts_at");--> statement-breakpoint
CREATE INDEX "events_organization_idx" ON "events" USING btree ("organization_id","starts_at") WHERE "events"."organization_id" is not null;--> statement-breakpoint
CREATE INDEX "events_space_idx" ON "events" USING btree ("space_id","starts_at") WHERE "events"."space_id" is not null;--> statement-breakpoint
CREATE INDEX "events_review_held_idx" ON "events" USING btree ("review_held_at") WHERE "events"."review_held_at" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "events_series_date_idx" ON "events" USING btree ("series_id","series_date");--> statement-breakpoint
CREATE UNIQUE INDEX "feature_flag_change_version_idx" ON "feature_flag_changes" USING btree ("key","version");--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_pictures_storage_key_idx" ON "gallery_pictures" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "gallery_pictures_event_idx" ON "gallery_pictures" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "gallery_pictures_group_idx" ON "gallery_pictures" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_pictures_event_cover_idx" ON "gallery_pictures" USING btree ("event_id") WHERE "gallery_pictures"."is_cover";--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_pictures_group_cover_idx" ON "gallery_pictures" USING btree ("group_id") WHERE "gallery_pictures"."is_cover";--> statement-breakpoint
CREATE INDEX "group_members_user_idx" ON "group_members" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "groups_invite_code_idx" ON "groups" USING btree ("invite_code");--> statement-breakpoint
CREATE UNIQUE INDEX "groups_name_unique_idx" ON "groups" USING btree (lower(btrim("name")));--> statement-breakpoint
CREATE INDEX "host_messages_event_created_idx" ON "host_messages" USING btree ("event_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "host_payouts_event_idx" ON "host_payouts" USING btree ("event_id");--> statement-breakpoint
CREATE UNIQUE INDEX "host_payouts_transfer_reference_idx" ON "host_payouts" USING btree ("transfer_reference");--> statement-breakpoint
CREATE INDEX "host_payouts_status_idx" ON "host_payouts" USING btree ("status");--> statement-breakpoint
CREATE INDEX "host_payouts_host_idx" ON "host_payouts" USING btree ("host_id");--> statement-breakpoint
CREATE INDEX "limit_counts_resets_idx" ON "limit_counts" USING btree ("resets_at");--> statement-breakpoint
CREATE INDEX "money_entries_partner_idx" ON "money_entries" USING btree ("organization_id","day");--> statement-breakpoint
CREATE INDEX "notifications_user_created_idx" ON "notifications" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "notifications_user_unread_idx" ON "notifications" USING btree ("user_id") WHERE "notifications"."read_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_contacts_phone_idx" ON "organization_contacts" USING btree ("organization_id","phone");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invites_email_idx" ON "organization_invites" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_invites_code_idx" ON "organization_invites" USING btree ("code_hash");--> statement-breakpoint
CREATE INDEX "organization_invites_organization_idx" ON "organization_invites" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "organization_members_organization_idx" ON "organization_members" USING btree ("organization_id");--> statement-breakpoint
CREATE UNIQUE INDEX "organization_spaces_name_idx" ON "organization_spaces" USING btree ("organization_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "payments_tx_ref_idx" ON "payments" USING btree ("tx_ref");--> statement-breakpoint
CREATE INDEX "payments_status_idx" ON "payments" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payments_booking_idx" ON "payments" USING btree ("booking_id");--> statement-breakpoint
CREATE INDEX "security_events_hour_idx" ON "security_events" USING btree ("hour");--> statement-breakpoint
CREATE INDEX "security_events_user_idx" ON "security_events" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_user_idx" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_impersonated_by_idx" ON "sessions" USING btree ("impersonated_by");--> statement-breakpoint
CREATE INDEX "space_closures_space_idx" ON "space_closures" USING btree ("space_id","starts_at");--> statement-breakpoint
CREATE INDEX "verifications_identifier_idx" ON "verifications" USING btree ("identifier");--> statement-breakpoint
INSERT INTO "feature_flags" ("key") VALUES ('chapa_payments'), ('feature_flags_demo'), ('partner_onboarding'), ('partner_workspace'), ('public_marketplace'), ('recurring_events') ON CONFLICT ("key") DO NOTHING;
