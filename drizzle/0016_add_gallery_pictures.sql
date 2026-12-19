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
CREATE TABLE "stored_picture_files" (
	"key" text PRIMARY KEY NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "stored_picture_files_size_limit" CHECK (octet_length("stored_picture_files"."data") between 1 and 1500000)
);
--> statement-breakpoint
ALTER TABLE "gallery_pictures" ADD CONSTRAINT "gallery_pictures_event_id_events_id_fk" FOREIGN KEY ("event_id") REFERENCES "public"."events"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gallery_pictures" ADD CONSTRAINT "gallery_pictures_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_pictures_storage_key_idx" ON "gallery_pictures" USING btree ("storage_key");--> statement-breakpoint
CREATE INDEX "gallery_pictures_event_idx" ON "gallery_pictures" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "gallery_pictures_group_idx" ON "gallery_pictures" USING btree ("group_id");--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_pictures_event_cover_idx" ON "gallery_pictures" USING btree ("event_id") WHERE "gallery_pictures"."is_cover";--> statement-breakpoint
CREATE UNIQUE INDEX "gallery_pictures_group_cover_idx" ON "gallery_pictures" USING btree ("group_id") WHERE "gallery_pictures"."is_cover";