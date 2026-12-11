import { z } from "zod";
import { idParam, router } from "../http"; import { db } from "../db";
const customers = router();
export const customersRouter = customers.instance;
const pageSize = 24;
const listQuery = z.object({
  q: z.string().trim().default(""),
  page: z.coerce.number().int().min(1).max(100000).optional(),
});
customers.get("/", async (q, r) => {
  const { q: kw, page } = listQuery.parse(q.query);
  const where = kw ? { OR: [{ name: { contains: kw, mode: "insensitive" as const } }, { phone: { contains: kw } }] } : {};
  const include = { _count: { select: { orders: { where: { status: { notIn: ["DRAFT", "CANCELLED", "RETURNED"] as ("DRAFT" | "CANCELLED" | "RETURNED")[] } } } } } };
  // Without `page` this is the short list the order form uses to suggest customers while typing.
  if (page === undefined) return void r.json(await db.customer.findMany({ where, orderBy: { id: "desc" }, take: 50, include }));
  const count = await db.customer.count({ where });
  const pages = Math.max(1, Math.ceil(count / pageSize));
  const current = Math.min(page, pages);
  const customers = await db.customer.findMany({ where, orderBy: { id: "desc" }, skip: (current - 1) * pageSize, take: pageSize, include });
  r.json({ customers, page: current, pageSize, pages, count });
});
customers.get("/:id", async (q, r) => {
  const c = await db.customer.findUniqueOrThrow({ where:{id:idParam.parse(q.params.id)}, include:{ orders:{ orderBy:{id:"desc"}, include:{items:{include:{variant:{include:{model:true}}}}} } } });
  const live = c.orders.filter(o => o.status !== "DRAFT" && o.status !== "CANCELLED" && o.status !== "RETURNED");
  r.json({ ...c, orderCount: live.length, totalValue: live.reduce((s,o)=>s+o.subtotal+o.shippingFee, 0),
           vip: c.orders.filter(o => o.status === "DELIVERED").length >= 3 });   // "Thân thiết": ≥3 đơn đã giao (đổi theo ý bạn)
});
