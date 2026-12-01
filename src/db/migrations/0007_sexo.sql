CREATE TYPE "public"."item_gender" AS ENUM('mujer', 'hombre');--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "gender" "item_gender" NOT NULL;--> statement-breakpoint
CREATE INDEX "items_gender_idx" ON "items" USING btree ("gender");