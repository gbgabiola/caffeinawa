ALTER TABLE "Coffee" ADD COLUMN "options" JSONB;
UPDATE "Coffee" SET "category"='coffee' WHERE "category" IN ('espresso','latte','cappuccino','americano','cold_brew');
ALTER TABLE "CartItem" ADD COLUMN "selection" JSONB, ADD COLUMN "configurationKey" TEXT NOT NULL DEFAULT 'legacy';
DROP INDEX "CartItem_cartId_coffeeId_key";
CREATE UNIQUE INDEX "CartItem_cartId_coffeeId_configurationKey_key" ON "CartItem"("cartId","coffeeId","configurationKey");
ALTER TABLE "OrderItem" ADD COLUMN "drink" JSONB;
