CREATE TABLE "OrderExchange" (
    "id" SERIAL NOT NULL,
    "orderId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdBy" TEXT,
    "reason" TEXT,
    "previous" JSONB NOT NULL,
    CONSTRAINT "OrderExchange_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrderExchange_orderId_idx" ON "OrderExchange"("orderId");
ALTER TABLE "OrderExchange" ADD CONSTRAINT "OrderExchange_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;
