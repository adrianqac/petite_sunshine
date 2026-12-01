ALTER TABLE "suppliers" RENAME COLUMN "email" TO "username";--> statement-breakpoint
-- Los correos existentes se vuelven usuario con lo que va antes de la arroba.
UPDATE "suppliers" SET "username" = left(lower(split_part("username", '@', 1)), 40) WHERE "username" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "suppliers" ALTER COLUMN "username" SET DATA TYPE varchar(40);--> statement-breakpoint
DROP INDEX "suppliers_email_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "suppliers_username_idx" ON "suppliers" USING btree ("username");