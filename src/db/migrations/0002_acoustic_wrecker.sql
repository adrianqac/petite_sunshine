CREATE TYPE "public"."settlement_kind" AS ENUM('owner_payout', 'seller_commission');--> statement-breakpoint
CREATE TABLE "business_settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"seller_commission_rate_bps" integer DEFAULT 2000 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sale_items" ADD COLUMN "seller_commission_rate_bps" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sale_items" ADD COLUMN "seller_commission_cents" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "sale_items" ADD COLUMN "seller_settlement_id" integer;--> statement-breakpoint
ALTER TABLE "settlements" ADD COLUMN "kind" "settlement_kind" DEFAULT 'owner_payout' NOT NULL;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_seller_settlement_id_settlements_id_fk" FOREIGN KEY ("seller_settlement_id") REFERENCES "public"."settlements"("id") ON DELETE no action ON UPDATE no action;