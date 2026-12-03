DROP INDEX "sale_items_item_idx";--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "quantity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "stock" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
-- Lo ya vendido no tiene piezas en piso (antes de esto cada prenda era una sola pieza).
UPDATE "items" SET "stock" = 0 WHERE "status" = 'sold';--> statement-breakpoint
CREATE INDEX "sale_items_item_idx" ON "sale_items" USING btree ("item_id");--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_stock_check" CHECK ("items"."stock" >= 0 and "items"."stock" <= "items"."quantity");