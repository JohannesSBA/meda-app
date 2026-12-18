CREATE TABLE "host_payout_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"chapa_subaccount_id" text NOT NULL,
	"bank_code" text NOT NULL,
	"bank_name" text NOT NULL,
	"account_name" text NOT NULL,
	"account_last4" text NOT NULL,
	"split_approved_at" timestamp with time zone,
	"split_approved_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "payout_subaccount_id" text;--> statement-breakpoint
ALTER TABLE "payments" ADD COLUMN "meda_fee_santim" integer DEFAULT 0 NOT NULL;