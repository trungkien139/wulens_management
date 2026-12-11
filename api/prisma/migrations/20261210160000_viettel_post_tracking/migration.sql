CREATE TABLE "ViettelPostTracking" (
    "trackingCode" TEXT NOT NULL,
    "status" "OrderStatus" NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ViettelPostTracking_pkey" PRIMARY KEY ("trackingCode")
);
