CREATE TYPE "public"."delivery_days" AS ENUM('daily', 'weekdays');--> statement-breakpoint
ALTER TABLE "preferences" ADD COLUMN "delivery_days" "delivery_days" DEFAULT 'daily' NOT NULL;