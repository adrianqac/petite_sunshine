ALTER TABLE "sales" ADD COLUMN "tax_rate_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sales" ADD COLUMN "tax_cents" integer DEFAULT 0 NOT NULL;