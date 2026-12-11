import { LOW_STOCK_THRESHOLD, router } from "../http"; import { db, vnDate, vnMonthStart } from "../db";
const dashboard = router();
export const dashboardRouter = dashboard.instance;
const revenue = async (from: Date, to: Date) => (await db.order.aggregate({ _sum:{subtotal:true}, where:{status:"DELIVERED", deliveredAt:{gte:from,lt:to}} }))._sum.subtotal ?? 0;
dashboard.get("/", async (_q, r) => {
  const month = vnDate().slice(0, 7);
  const start = vnMonthStart(month);
  const prev = vnMonthStart(month, -1);
  const next = vnMonthStart(month, 1);
  const [cur, last, delivered, pending, stockSum, low, recent] = await Promise.all([
    revenue(start, next), revenue(prev, start),
    db.order.count({ where:{status:"DELIVERED"} }), db.order.count({ where:{status:"PENDING"} }),
    db.lensVariant.aggregate({ where: { model: { isActive: true } }, _sum:{quantity:true} }),
    db.$queryRaw`
      SELECT name, quantity, accessory FROM (
        SELECT m.name, COALESCE(SUM(v.quantity), 0)::int AS quantity, FALSE AS accessory
        FROM "LensModel" m LEFT JOIN "LensVariant" v ON v."modelId" = m.id
        WHERE m."isActive" GROUP BY m.id HAVING COALESCE(SUM(v.quantity), 0) <= ${LOW_STOCK_THRESHOLD}
        UNION ALL
        SELECT name, quantity, TRUE FROM "Accessory" WHERE "isActive" AND quantity <= ${LOW_STOCK_THRESHOLD}
      ) AS inventory ORDER BY quantity, name LIMIT 6`,
    db.order.findMany({ take:5, orderBy:{id:"desc"}, where:{status:{not:"DRAFT"}}, include:{customer:true, items:{include:{variant:{include:{model:true}}}}} }),
  ]);
  const owner = r.locals.actor.owner;
  r.json({ revenue: owner ? cur : null, growthPct: owner && last ? +(((cur-last)/last)*100).toFixed(1) : null, delivered, pending, totalPieces: stockSum._sum.quantity ?? 0, low, recent });
});
