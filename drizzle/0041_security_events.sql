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
ALTER TABLE "security_events" ADD CONSTRAINT "security_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "security_events_hour_idx" ON "security_events" USING btree ("hour");--> statement-breakpoint
CREATE INDEX "security_events_user_idx" ON "security_events" USING btree ("user_id");