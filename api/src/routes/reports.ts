import { z } from "zod";
import { db, vnDate, vnMonthStart } from "../db";
import { requireOwner, router } from "../http";

const reports = router();
export const reportsRouter = reports.instance;

reports.get("/revenue", async (request, response) => {
  requireOwner(response);
  const currentYear = Number(vnDate().slice(0, 4));
  const year = z.coerce.number().int().min(1000).max(9999).default(currentYear).parse(request.query.year);
  const firstMonth = `${year}-01`;
  const start = vnMonthStart(firstMonth);
  const end = vnMonthStart(firstMonth, 12);
  const rows = await db.$queryRaw<{ month: string; orders: number; revenue: number; avgPerOrder: number }[]>`
    SELECT to_char("deliveredAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') AS month,
           COUNT(*)::int AS orders, SUM(subtotal)::double precision AS revenue,
           ROUND(AVG(subtotal))::double precision AS "avgPerOrder"
    FROM "Order"
    WHERE status = 'DELIVERED' AND "deliveredAt" >= ${start} AND "deliveredAt" < ${end}
    GROUP BY 1 ORDER BY 1 DESC`;
  // Cost is the one saved with the order; older orders fall back to the model's current cost.
  // Pieces without any cost are left out of the profit and counted separately.
  const sales = await db.$queryRaw<{
    modelId: number; name: string; sku: string; pieces: number; revenue: number;
    costedRevenue: number; cost: number; uncostedPieces: number;
  }[]>`
    SELECT m.id AS "modelId", m.name, m.sku,
           SUM(i.quantity)::int AS pieces,
           SUM(i.quantity * i."unitPrice")::double precision AS revenue,
           COALESCE(SUM(i.quantity * i."unitPrice") FILTER (WHERE COALESCE(i."unitCost", m."costPrice") IS NOT NULL), 0)::double precision AS "costedRevenue",
           COALESCE(SUM(i.quantity * COALESCE(i."unitCost", m."costPrice")), 0)::double precision AS cost,
           COALESCE(SUM(i.quantity) FILTER (WHERE COALESCE(i."unitCost", m."costPrice") IS NULL), 0)::int AS "uncostedPieces"
    FROM "OrderItem" i
    JOIN "Order" o ON o.id = i."orderId"
    JOIN "LensVariant" v ON v.id = i."variantId"
    JOIN "LensModel" m ON m.id = v."modelId"
    WHERE o.status = 'DELIVERED' AND o."deliveredAt" >= ${start} AND o."deliveredAt" < ${end}
    GROUP BY m.id ORDER BY pieces DESC, revenue DESC`;
  const sum = (key: "costedRevenue" | "cost" | "uncostedPieces" | "pieces") => sales.reduce((total, row) => total + row[key], 0);
  response.json({
    year, months: rows, total: rows.reduce((total, row) => total + row.revenue, 0),
    profit: {
      amount: Math.round(sum("costedRevenue") - sum("cost")),
      cost: Math.round(sum("cost")),
      soldPieces: sum("pieces"),
      uncostedPieces: sum("uncostedPieces"),
    },
    bestSellers: sales.slice(0, 10).map(row => ({
      modelId: row.modelId, name: row.name, sku: row.sku, pieces: row.pieces, revenue: Math.round(row.revenue),
      profit: row.uncostedPieces ? null : Math.round(row.costedRevenue - row.cost),
    })),
  });
});
