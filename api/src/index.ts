import { Prisma } from "@prisma/client";
import app from "./app";
import { db } from "./db";

const port = Number(process.env.PORT ?? 4000);
async function start() {
  if (!Prisma.OrderGiftScalarFieldEnum.stockDeducted) {
    throw new Error("Prisma Client chưa cập nhật. Chạy prisma generate rồi khởi động lại API.");
  }
  await db.orderGift.findFirst({ select: { stockDeducted: true } });
  await db.order.findFirst({ select: { packed: true, sale: true } });
  await db.lensModel.findFirst({ select: { warehouseId: true } });
  await db.accessory.findFirst({ select: { isActive: true } });
  await db.accessoryMovement.findFirst({ select: { id: true } });
  app.listen(port, process.env.API_HOST ?? "127.0.0.1", () => console.log(`API :${port}`));
}

void start().catch(async error => {
  console.error("Không thể khởi động API. Kiểm tra kết nối PostgreSQL và trạng thái migration.", error);
  await db.$disconnect();
  process.exitCode = 1;
});
