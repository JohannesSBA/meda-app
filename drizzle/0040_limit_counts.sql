ALTER TABLE "auth_attempts" RENAME TO "limit_counts";--> statement-breakpoint
ALTER TABLE "limit_counts" RENAME COLUMN "attempts" TO "tries";--> statement-breakpoint
ALTER TABLE "limit_counts" DROP CONSTRAINT "auth_attempts_positive";--> statement-breakpoint
DROP INDEX "auth_attempts_resets_idx";--> statement-breakpoint
CREATE INDEX "limit_counts_resets_idx" ON "limit_counts" USING btree ("resets_at");--> statement-breakpoint
ALTER TABLE "limit_counts" ADD CONSTRAINT "limit_counts_positive" CHECK ("limit_counts"."tries" > 0);