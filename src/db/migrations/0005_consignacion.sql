ALTER TABLE "business_settings" RENAME COLUMN "seller_commission_rate_bps" TO "consignment_rate_bps";--> statement-breakpoint
ALTER TABLE "business_settings" ALTER COLUMN "consignment_rate_bps" SET DEFAULT 4000;--> statement-breakpoint
-- La columna cambia de significado (antes: comisión por vender prenda ajena), así que no se hereda el valor viejo.
UPDATE "business_settings" SET "consignment_rate_bps" = 4000;--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "role" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "role" SET DEFAULT 'consignor'::text;--> statement-breakpoint
-- Las invitadas del modelo anterior pasan a ser empleadas: siguen entrando al sistema a vender.
UPDATE "suppliers" SET "role" = 'employee' WHERE "role" = 'supplier';--> statement-breakpoint
DROP TYPE "public"."supplier_role";--> statement-breakpoint
CREATE TYPE "public"."supplier_role" AS ENUM('owner', 'employee', 'consignor');--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "role" SET DEFAULT 'consignor'::"public"."supplier_role";--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "role" SET DATA TYPE "public"."supplier_role" USING "role"::"public"."supplier_role";--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "password_hash" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ADD COLUMN "store_rate_bps" integer;