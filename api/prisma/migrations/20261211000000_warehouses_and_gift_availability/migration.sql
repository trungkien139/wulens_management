BEGIN;

CREATE TYPE "WarehouseCode" AS ENUM ('V1', 'V2');
CREATE TABLE "Warehouse" (
  id SERIAL PRIMARY KEY,
  code "WarehouseCode" NOT NULL UNIQUE
);
INSERT INTO "Warehouse" (code) VALUES ('V1'), ('V2');

ALTER TABLE "LensModel" ADD COLUMN "warehouseId" INTEGER;
UPDATE "LensModel" SET "warehouseId" = (SELECT id FROM "Warehouse" WHERE code = 'V1');
ALTER TABLE "LensModel" ALTER COLUMN "warehouseId" SET NOT NULL;
ALTER TABLE "LensModel" ADD CONSTRAINT "LensModel_warehouseId_fkey"
  FOREIGN KEY ("warehouseId") REFERENCES "Warehouse" (id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "LensModel_warehouseId_idx" ON "LensModel" ("warehouseId");

ALTER TABLE "Accessory" ADD COLUMN "isActive" BOOLEAN NOT NULL DEFAULT true;
UPDATE "Accessory" SET "isActive" = false WHERE lower(btrim(name)) = 'dung dịch nhỏ mắt';

COMMIT;
