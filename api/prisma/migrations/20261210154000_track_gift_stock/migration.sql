-- Existing orders do not record whether the accessory decrement succeeded.
ALTER TABLE "OrderGift" ADD COLUMN "stockDeducted" BOOLEAN NOT NULL DEFAULT false;
