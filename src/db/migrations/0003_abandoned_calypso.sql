ALTER TYPE "public"."settlement_kind" ADD VALUE 'person_net';--> statement-breakpoint
ALTER TABLE "settlements" ADD COLUMN "receivable_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "settlements" ADD COLUMN "payable_cents" integer DEFAULT 0 NOT NULL;