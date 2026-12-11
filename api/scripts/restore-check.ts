// Run after restoring a backup into a scratch database: fails unless the core tables have data.
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
async function main() {
  const counts = {
    warehouse: await db.warehouse.count(), lensModel: await db.lensModel.count(), lensVariant: await db.lensVariant.count(),
    customer: await db.customer.count(), order: await db.order.count(), orderItem: await db.orderItem.count(),
  };
  console.log(JSON.stringify(counts));
  const empty = Object.entries(counts).filter(([, count]) => count === 0).map(([name]) => name);
  if (empty.length) throw new Error(`Bản khôi phục thiếu dữ liệu: ${empty.join(", ")}`);
  const orphan = await db.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "OrderItem" i LEFT JOIN "Order" o ON o.id = i."orderId" WHERE o.id IS NULL`;
  if (Number(orphan[0].n)) throw new Error("Có dòng đơn không thuộc đơn nào");
  console.log("Bản sao lưu khôi phục được và nhất quán.");
}
main().finally(() => db.$disconnect());
