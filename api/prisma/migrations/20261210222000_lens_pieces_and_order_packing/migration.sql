BEGIN;

ALTER TABLE "Order" ADD COLUMN "packed" BOOLEAN NOT NULL DEFAULT false;
UPDATE "Order" SET "packed" = true WHERE status IN ('SHIPPING', 'DELIVERED');
CREATE INDEX "Order_orderDate_id_idx" ON "Order" ("orderDate", id);

-- Keep half-dong unit prices exact for legacy prices that were odd.
ALTER TABLE "LensModel" ALTER COLUMN price TYPE DOUBLE PRECISION USING (price / 2.0);
ALTER TABLE "OrderItem" ALTER COLUMN "unitPrice" TYPE DOUBLE PRECISION USING ("unitPrice" / 2.0);
ALTER TABLE "StockMovement" ALTER COLUMN "unitCost" TYPE DOUBLE PRECISION USING ("unitCost" / 2.0);

UPDATE "LensVariant" SET quantity = quantity * 2, "lowStockThreshold" = "lowStockThreshold" * 2;
ALTER TABLE "LensVariant" ALTER COLUMN "lowStockThreshold" SET DEFAULT 12;
UPDATE "OrderItem" SET quantity = quantity * 2;
UPDATE "StockMovement" SET quantity = quantity * 2;

COMMIT;
