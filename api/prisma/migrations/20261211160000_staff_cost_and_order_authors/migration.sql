ALTER TABLE "LensModel" ADD COLUMN "costPrice" DOUBLE PRECISION;
ALTER TABLE "OrderItem" ADD COLUMN "unitCost" DOUBLE PRECISION;
ALTER TABLE "Order" ADD COLUMN "createdBy" TEXT, ADD COLUMN "updatedBy" TEXT;

CREATE TABLE "StaffUser" (
    "id" SERIAL NOT NULL,
    "username" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sessionVersion" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "StaffUser_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "StaffUser_username_key" ON "StaffUser"("username");
