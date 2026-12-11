ALTER TABLE "Order" ADD COLUMN "viettelPostDelivered" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "Order_tracking_normalized_idx"
  ON "Order" (upper(btrim("trackingCode")))
  WHERE "trackingCode" IS NOT NULL;

CREATE INDEX "StockMovement_orderId_idx" ON "StockMovement" ("orderId");
