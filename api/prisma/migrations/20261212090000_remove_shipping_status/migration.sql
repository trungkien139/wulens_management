-- The "Dang giao" status is gone: those orders wait for delivery as pending (their stock is already reserved).
UPDATE "Order" SET status = 'PENDING' WHERE status = 'SHIPPING';
