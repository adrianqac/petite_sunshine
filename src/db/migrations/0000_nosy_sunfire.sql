CREATE TYPE "public"."item_condition" AS ENUM('nuevo_con_etiqueta', 'como_nuevo', 'muy_bueno', 'bueno', 'con_detalles');--> statement-breakpoint
CREATE TYPE "public"."item_status" AS ENUM('available', 'reserved', 'sold', 'returned', 'lost');--> statement-breakpoint
CREATE TYPE "public"."payment_method" AS ENUM('efectivo', 'transferencia', 'tarjeta', 'otro');--> statement-breakpoint
CREATE TYPE "public"."reservation_status" AS ENUM('active', 'converted', 'expired', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."sale_channel" AS ENUM('presencial', 'whatsapp', 'instagram', 'otro');--> statement-breakpoint
CREATE TYPE "public"."settlement_status" AS ENUM('open', 'paid');--> statement-breakpoint
CREATE TYPE "public"."supplier_role" AS ENUM('owner', 'supplier');--> statement-breakpoint
CREATE TYPE "public"."supplier_status" AS ENUM('active', 'paused', 'left');--> statement-breakpoint
CREATE TABLE "item_photos" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" integer NOT NULL,
	"path" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(12) NOT NULL,
	"supplier_id" integer NOT NULL,
	"title" varchar(120) NOT NULL,
	"category" varchar(40) NOT NULL,
	"size" varchar(16),
	"brand" varchar(60),
	"color" varchar(40),
	"condition" "item_condition" DEFAULT 'muy_bueno' NOT NULL,
	"list_price_cents" integer NOT NULL,
	"cost_cents" integer,
	"status" "item_status" DEFAULT 'available' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sold_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "reservations" (
	"id" serial PRIMARY KEY NOT NULL,
	"item_id" integer NOT NULL,
	"customer_name" varchar(120) NOT NULL,
	"customer_contact" varchar(120),
	"deposit_cents" integer DEFAULT 0 NOT NULL,
	"status" "reservation_status" DEFAULT 'active' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_supplier_id" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sale_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"sale_id" integer NOT NULL,
	"item_id" integer NOT NULL,
	"supplier_id" integer NOT NULL,
	"item_code" varchar(12) NOT NULL,
	"item_title" varchar(120) NOT NULL,
	"unit_price_cents" integer NOT NULL,
	"line_discount_cents" integer DEFAULT 0 NOT NULL,
	"line_total_cents" integer NOT NULL,
	"commission_rate_bps" integer NOT NULL,
	"commission_cents" integer NOT NULL,
	"payout_cents" integer NOT NULL,
	"settlement_id" integer,
	"sold_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sales" (
	"id" serial PRIMARY KEY NOT NULL,
	"channel" "sale_channel" DEFAULT 'presencial' NOT NULL,
	"payment_method" "payment_method" DEFAULT 'efectivo' NOT NULL,
	"customer_name" varchar(120),
	"customer_contact" varchar(120),
	"subtotal_cents" integer NOT NULL,
	"discount_cents" integer DEFAULT 0 NOT NULL,
	"total_cents" integer NOT NULL,
	"sold_by_supplier_id" integer NOT NULL,
	"notes" text,
	"sold_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settlements" (
	"id" serial PRIMARY KEY NOT NULL,
	"supplier_id" integer NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"gross_cents" integer NOT NULL,
	"commission_cents" integer NOT NULL,
	"payout_cents" integer NOT NULL,
	"status" "settlement_status" DEFAULT 'open' NOT NULL,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "suppliers" (
	"id" serial PRIMARY KEY NOT NULL,
	"code_prefix" varchar(3) NOT NULL,
	"display_name" varchar(80) NOT NULL,
	"email" varchar(160) NOT NULL,
	"phone" varchar(30),
	"password_hash" text NOT NULL,
	"role" "supplier_role" DEFAULT 'supplier' NOT NULL,
	"status" "supplier_status" DEFAULT 'active' NOT NULL,
	"commission_rate_bps" integer DEFAULT 0 NOT NULL,
	"next_item_seq" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "item_photos" ADD CONSTRAINT "item_photos_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservations" ADD CONSTRAINT "reservations_created_by_supplier_id_suppliers_id_fk" FOREIGN KEY ("created_by_supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_sale_id_sales_id_fk" FOREIGN KEY ("sale_id") REFERENCES "public"."sales"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sale_items" ADD CONSTRAINT "sale_items_settlement_id_settlements_id_fk" FOREIGN KEY ("settlement_id") REFERENCES "public"."settlements"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sales" ADD CONSTRAINT "sales_sold_by_supplier_id_suppliers_id_fk" FOREIGN KEY ("sold_by_supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "settlements" ADD CONSTRAINT "settlements_supplier_id_suppliers_id_fk" FOREIGN KEY ("supplier_id") REFERENCES "public"."suppliers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_photos_item_idx" ON "item_photos" USING btree ("item_id","position");--> statement-breakpoint
CREATE UNIQUE INDEX "items_code_idx" ON "items" USING btree ("code");--> statement-breakpoint
CREATE INDEX "items_supplier_status_idx" ON "items" USING btree ("supplier_id","status");--> statement-breakpoint
CREATE INDEX "items_category_idx" ON "items" USING btree ("category");--> statement-breakpoint
CREATE INDEX "reservations_item_status_idx" ON "reservations" USING btree ("item_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "sale_items_item_idx" ON "sale_items" USING btree ("item_id");--> statement-breakpoint
CREATE INDEX "sale_items_supplier_idx" ON "sale_items" USING btree ("supplier_id","sold_at");--> statement-breakpoint
CREATE INDEX "sale_items_settlement_idx" ON "sale_items" USING btree ("settlement_id");--> statement-breakpoint
CREATE INDEX "sales_sold_at_idx" ON "sales" USING btree ("sold_at");--> statement-breakpoint
CREATE INDEX "settlements_supplier_idx" ON "settlements" USING btree ("supplier_id","period_end");--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_code_prefix_idx" ON "suppliers" USING btree ("code_prefix");--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_email_idx" ON "suppliers" USING btree ("email");