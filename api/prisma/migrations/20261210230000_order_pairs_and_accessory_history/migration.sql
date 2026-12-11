BEGIN;
CREATE TYPE "EyeSide" AS ENUM ('LEFT', 'RIGHT', 'UNKNOWN');
ALTER TABLE "Order" ADD COLUMN "sale" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "buyTwoGetOne" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "OrderItem" ADD COLUMN "isFree" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "eye" "EyeSide" NOT NULL DEFAULT 'UNKNOWN',
  ADD COLUMN "pairGroup" INTEGER,
  ADD COLUMN "linePosition" INTEGER;
ALTER TABLE "OrderItem" ADD CONSTRAINT "OrderItem_free_unit_check"
  CHECK (NOT "isFree" OR (quantity = 1 AND "unitPrice" = 0 AND "pairGroup" IS NOT NULL));
CREATE UNIQUE INDEX "OrderItem_orderId_pairGroup_eye_key" ON "OrderItem" ("orderId", "pairGroup", "eye");
UPDATE "LensVariant" SET "lowStockThreshold" = 10 WHERE "lowStockThreshold" <> 10;
ALTER TABLE "LensVariant" ALTER COLUMN "lowStockThreshold" SET DEFAULT 10;
CREATE TABLE "AccessoryMovement" (
  id SERIAL PRIMARY KEY,
  "accessoryId" INTEGER NOT NULL REFERENCES "Accessory"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  type "MovementType" NOT NULL,
  quantity INTEGER NOT NULL,
  reason TEXT,
  "orderId" INTEGER REFERENCES "Order"(id) ON DELETE SET NULL ON UPDATE CASCADE,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "AccessoryMovement_createdAt_idx" ON "AccessoryMovement" ("createdAt");
COMMIT;
