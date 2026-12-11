import type { Request, Response } from "express";
import { z } from "zod";
import { Prisma, type OrderStatus } from "@prisma/client";
import { dateParam, db, monthParam, vnDate, yearParam } from "../db";
import { HttpError, idParam, lensPower, MAX_INT, nonnegative, piecePrice, quantity, router, stockRange } from "../http";

const orders = router();
export const ordersRouter = orders.instance;
const include = {
  customer: true,
  items: { include: { variant: { include: { model: true } } }, orderBy: [{ linePosition: "asc" }, { id: "asc" }] },
  gifts: { include: { accessory: true } },
} satisfies Prisma.OrderInclude;

const filters = { pending: "PENDING", delivered: "DELIVERED", draft: "DRAFT" } as const;
const listQuery = z.object({
  status: z.enum(["all", "pending", "delivered", "draft"]).default("all"),
  date: dateParam.optional(),
  month: monthParam.optional(),
  year: yearParam.optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  q: z.string().trim().default(""),
});
const pageSize = 20;

const pickListQuery = z.object({ date: dateParam.optional() });

orders.get("/pick-list", async (request, response) => {
  const { date = vnDate() } = pickListQuery.parse(request.query);
  const ordersForPicking = await db.order.findMany({
    where: {
      orderDate: new Date(date),
      status: "PENDING",
      packed: false,
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      code: true,
      status: true,
      packed: true,
      customer: { select: { name: true } },
      items: {
        select: {
          quantity: true,
          isFree: true,
          variant: {
            select: {
              power: true,
              model: { select: { name: true, sku: true, warehouse: { select: { code: true } } } },
            },
          },
        },
      },
      gifts: { select: { quantity: true, accessory: { select: { name: true } } } },
    },
  });
  response.json({
    date,
    orders: ordersForPicking.map(order => {
      const byVariant = new Map<string, {
        name: string; sku: string; warehouse: string; power: number; quantity: number; freeQuantity: number;
      }>();
      for (const item of order.items) {
        const model = item.variant.model;
        const degree = Number(item.variant.power);
        const key = `${model.sku}:${degree.toFixed(2)}`;
        const line = byVariant.get(key) ?? {
          name: model.name, sku: model.sku, warehouse: model.warehouse.code, power: degree, quantity: 0, freeQuantity: 0,
        };
        line.quantity += item.quantity;
        if (item.isFree) line.freeQuantity += item.quantity;
        byVariant.set(key, line);
      }
      return {
        id: order.id,
        code: order.code,
        status: order.status,
        packed: order.packed,
        customer: order.customer,
        items: [...byVariant.values()],
        gifts: order.gifts,
      };
    }),
  });
});

orders.get("/", async (request, response) => {
  const { status, date, month, year, page, q } = listQuery.parse(request.query);
  const today = new Date(vnDate());
  const search: Prisma.OrderWhereInput = {};
  // Order dates are calendar dates stored as PostgreSQL DATE.
  const period = date ?? month ?? year;
  if (period) {
    const start = new Date(period);
    const end = new Date(start);
    if (date) end.setUTCDate(end.getUTCDate() + 1);
    else if (month) end.setUTCMonth(end.getUTCMonth() + 1);
    else end.setUTCFullYear(end.getUTCFullYear() + 1);
    search.orderDate = { gte: start, lt: end };
  }
  if (q) search.OR = [
    { code: { contains: q, mode: "insensitive" } },
    { customer: { name: { contains: q, mode: "insensitive" } } },
    { customer: { phone: { contains: q } } },
    { trackingCode: { contains: q, mode: "insensitive" } },
  ];
  const numberedStatus = status === "draft" ? "DRAFT" : { not: "DRAFT" } as const;
  const where: Prisma.OrderWhereInput = {
    ...search, status: status === "all" ? numberedStatus : filters[status],
  };
  const result = await db.$transaction(async tx => {
    const [count, groups, todayTotal] = await Promise.all([
      tx.order.count({ where }),
      tx.order.groupBy({ by: ["status"], _count: true, where: search }),
      tx.order.count({ where: { orderDate: today, status: { not: "DRAFT" } } }),
    ]);
    const count_ = (value: OrderStatus) => groups.find(group => group.status === value)?._count ?? 0;
    const summary = {
      total: groups.filter(group => group.status !== "DRAFT").reduce((sum, group) => sum + group._count, 0),
      today: todayTotal,
      pending: count_("PENDING"),
      delivered: count_("DELIVERED"),
      draft: count_("DRAFT"),
    };
    const pages = Math.max(1, Math.ceil(count / pageSize));
    const current = Math.min(page, pages);
    const paging = { page: current, pageSize, pages, count };
    if (!count) return { orders: [], summary, ...paging };

    const orderBy = [{ orderDate: "desc" }, { id: "asc" }] as const;
    const list = await tx.order.findMany({
      where, orderBy: [...orderBy], include, skip: (current - 1) * pageSize, take: pageSize,
    });

    // Rank within the full day, so a day split across pages, a search or a status filter never renumbers orders.
    const orderDate = { in: [...new Set(list.map(order => order.orderDate.getTime()))].map(time => new Date(time)) };
    const dailyOrders = await tx.order.findMany({
      where: { orderDate, status: numberedStatus },
      orderBy: [...orderBy],
      select: { id: true, orderDate: true },
    });
    const totals = new Map<number, number>();
    const positions = new Map<number, number>();
    for (const order of dailyOrders) {
      const day = order.orderDate.getTime();
      const position = (totals.get(day) ?? 0) + 1;
      totals.set(day, position);
      positions.set(order.id, position);
    }
    return {
      summary,
      ...paging,
      orders: list.map(order => ({
        ...order,
        dailyNumber: positions.get(order.id),
        dailyTotal: totals.get(order.orderDate.getTime()),
        total: order.subtotal + order.shippingFee,
      })),
    };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  response.json(result);
});

const transitions: Record<OrderStatus, OrderStatus[]> = {
  DRAFT: ["PENDING", "CANCELLED"],
  PENDING: ["DELIVERED", "CANCELLED", "RETURNED"],
  // No longer used; kept so that an order restored from an old backup can still be closed.
  SHIPPING: ["DELIVERED", "CANCELLED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: [],
  RETURNED: [],
};

orders.get("/:id", async (request, response) => {
  const order = await db.order.findUniqueOrThrow({ where: { id: idParam.parse(request.params.id) }, include });
  const exchanges = await db.orderExchange.findMany({ where: { orderId: order.id }, orderBy: { id: "desc" } });
  response.json({
    ...order,
    allowedStatuses: transitions[order.status],
    editable: editable.includes(order.status),
    exchangeable: order.status === "DELIVERED",
    exchanges,
  });
});

const piece = z.object({ modelId: quantity, power: lensPower });
const paidPiece = piece.extend({
  quantity,
  unitPrice: piecePrice.optional(),
  eye: z.enum(["LEFT", "RIGHT", "UNKNOWN"]).default("UNKNOWN"),
  pairGroup: quantity.optional(),
});

const orderIn = z.object({
  customer: z.object({
    name: z.string().trim().min(1),
    phone: z.string().trim().regex(/^\+?[\d ()-]+$/).transform(value => value.replace(/[ ()-]/g, ""))
      .pipe(z.string().regex(/^\+?\d{8,15}$/)),
    address: z.string().trim().optional(),
  }),
  orderDate: dateParam.optional(),
  packed: z.boolean().default(false),
  shippingFee: nonnegative.default(0),
  note: z.string().trim().optional(),
  trackingCode: z.string().trim().max(100).optional(),
  items: z.array(paidPiece).min(1).max(200),
  sale: z.boolean().default(false),
  buyTwoGetOne: z.boolean().default(false),
  freePairs: z.array(z.object({ left: piece, right: piece })).max(50).default([]),
  gifts: z.array(z.object({ accessoryId: quantity, quantity: nonnegative })).optional(),
  giftIds: z.array(quantity).transform(values => [...new Set(values)].sort((a, b) => a - b)).default([]),
  draft: z.boolean().default(false),
  reason: z.string().trim().max(500).optional(),
});

function orderPieces(input: z.infer<typeof orderIn>) {
  const groups = new Map<number, z.infer<typeof paidPiece>[]>();
  for (const item of input.items) {
    if (input.sale && item.unitPrice === undefined) throw new HttpError(400, "Nhập giá sale trên mỗi chiếc.");
    if (item.pairGroup === undefined) {
      if (item.eye !== "UNKNOWN") throw new HttpError(400, "Một chiếc lẻ không thuộc nhóm đôi.");
      continue;
    }
    const group = groups.get(item.pairGroup) ?? [];
    group.push(item);
    groups.set(item.pairGroup, group);
  }
  for (const group of groups.values()) {
    if (group.length !== 2 || !group.some(item => item.eye === "LEFT") || !group.some(item => item.eye === "RIGHT") ||
        group.some(item => item.quantity !== 1 || item.modelId !== group[0].modelId)) {
      throw new HttpError(400, "Mỗi đôi mua cần một chiếc mắt trái và một chiếc mắt phải cùng mẫu lens.");
    }
  }
  const paidCount = input.items.reduce((total, item) => total + item.quantity, 0);
  if (paidCount > 200) throw new HttpError(400, "Mỗi đơn hỗ trợ tối đa 200 chiếc mua.");
  const expected = input.buyTwoGetOne ? Math.floor(paidCount / 4) : 0;
  if (input.freePairs.length !== expected) {
    throw new HttpError(400, `Đơn này có ${expected} đôi tặng. Vui lòng chọn đúng số đôi tặng.`);
  }
  const lines = input.items.flatMap(item =>
    Array.from({ length: item.quantity }, () => ({ ...item, quantity: 1, isFree: false })),
  );
  let nextGroup = 1;
  for (const pair of input.freePairs) {
    while (groups.has(nextGroup)) nextGroup++;
    lines.push(
      { ...pair.left, quantity: 1, unitPrice: 0, eye: "LEFT", pairGroup: nextGroup, isFree: true },
      { ...pair.right, quantity: 1, unitPrice: 0, eye: "RIGHT", pairGroup: nextGroup, isFree: true },
    );
    nextGroup++;
  }
  return lines;
}

type StockOrder = {
  id: number;
  code: string | null;
  items: { variantId: number; quantity: number }[];
  gifts: { accessoryId: number; quantity: number; stockDeducted: boolean }[];
};

async function changeLens(tx: Prisma.TransactionClient, order: StockOrder, variantId: number, delta: number, exchange = false) {
  const result = await tx.lensVariant.updateMany({
    where: { id: variantId, quantity: stockRange(delta) },
    data: { quantity: { increment: delta } },
  });
  if (!result.count) {
    throw new HttpError(409, delta < 0 ? "Không đủ tồn kho cho sản phẩm đã chọn" : "Hoàn kho vượt giới hạn tồn lens");
  }
  return {
    variantId, orderId: order.id, quantity: Math.abs(delta), type: delta < 0 ? "OUT" : "IN",
    reason: exchange ? (delta < 0 ? `Đổi hàng đơn ${order.code}: xuất lens mới` : `Đổi hàng đơn ${order.code}: nhận lại lens cũ`)
      : delta < 0 ? "Bán hàng" : `Hoàn kho đơn ${order.code}`,
  } satisfies Prisma.StockMovementCreateManyInput;
}

async function syncLens(tx: Prisma.TransactionClient, order: StockOrder, reserve: boolean, exchange = false) {
  const ledger = await tx.stockMovement.groupBy({
    by: ["type", "variantId"],
    where: { orderId: order.id, type: { in: ["IN", "OUT"] } },
    _sum: { quantity: true },
  });
  const deltas = new Map<number, number>();
  for (const move of ledger) {
    const current = deltas.get(move.variantId) ?? 0;
    const quantity = move._sum.quantity ?? 0;
    deltas.set(move.variantId, current + (move.type === "OUT" ? quantity : -quantity));
  }
  if (reserve) {
    for (const item of order.items) {
      deltas.set(item.variantId, (deltas.get(item.variantId) ?? 0) - item.quantity);
    }
  }
  const movements: Prisma.StockMovementCreateManyInput[] = [];
  for (const [variantId, delta] of [...deltas].sort(([a], [b]) => a - b)) {
    if (!delta) continue;
    if (delta < -MAX_INT || delta > MAX_INT) throw new HttpError(409, "Số chiếc vượt giới hạn tồn lens");
    movements.push(await changeLens(tx, order, variantId, delta, exchange));
  }
  if (movements.length) await tx.stockMovement.createMany({ data: movements });
}

async function syncGifts(tx: Prisma.TransactionClient, order: StockOrder, reserve: boolean) {
  const gifts = [...order.gifts].sort((a, b) => a.accessoryId - b.accessoryId).filter(gift => gift.stockDeducted !== reserve);
  if (!gifts.length) return;
  for (const gift of gifts) {
    const delta = reserve ? -gift.quantity : gift.quantity;
    const updated = await tx.accessory.updateMany({
      where: { id: gift.accessoryId, quantity: stockRange(delta) },
      data: { quantity: { increment: delta } },
    });
    if (!updated.count) {
      throw new HttpError(409, reserve ? "Không đủ tồn kho cho quà tặng đã chọn" : "Hoàn kho vượt giới hạn tồn quà tặng");
    }
  }
  await tx.accessoryMovement.createMany({
    data: gifts.map(gift => ({ accessoryId: gift.accessoryId, orderId: order.id, quantity: gift.quantity,
      type: reserve ? "OUT" : "IN", reason: reserve ? "Quà tặng kèm đơn" : "Hoàn quà tặng kèm đơn" })),
  });
  await tx.orderGift.updateMany({
    where: { orderId: order.id, accessoryId: { in: gifts.map(gift => gift.accessoryId) } },
    data: { stockDeducted: reserve },
  });
}

function readOrder(body: unknown) {
  const input = orderIn.parse(body);
  const pieces = orderPieces(input);
  if (input.gifts && input.giftIds.length) throw new HttpError(400, "Chỉ gửi một danh sách quà tặng.");
  const gifts = input.gifts ?? input.giftIds.map(accessoryId => ({ accessoryId, quantity: 1 }));
  if (new Set(gifts.map(gift => gift.accessoryId)).size !== gifts.length) {
    throw new HttpError(400, "Mỗi loại quà tặng chỉ được nhập một lần.");
  }
  return { input, pieces, gifts: gifts.filter(gift => gift.quantity > 0) };
}

// Validates gifts and lenses, saves the customer and returns everything an order row needs.
// `keptGiftIds` are gifts already on the order, allowed even if they are no longer offered.
async function prepareOrder(tx: Prisma.TransactionClient, { input, pieces, gifts }: ReturnType<typeof readOrder>, keptGiftIds: number[] = []) {
  const added = gifts.filter(gift => !keptGiftIds.includes(gift.accessoryId));
  if (added.length) {
    const active = await tx.accessory.count({
      where: { id: { in: added.map(gift => gift.accessoryId) }, isActive: true },
    });
    if (active !== added.length) throw new HttpError(400, "Có quà tặng đã ngừng sử dụng hoặc không tồn tại.");
  }
  const customer = await tx.customer.upsert({
    where: { phone: input.customer.phone },
    update: { name: input.customer.name, address: input.customer.address },
    create: input.customer,
  });
  if (!customer.code) {
    await tx.customer.update({
      where: { id: customer.id }, data: { code: `KH${String(customer.id).padStart(4, "0")}` },
    });
  }
  const lines: Prisma.OrderItemCreateManyOrderInput[] = [];
  const piecesByVariant = new Map<number, number>();
  let subtotal = 0;
  const variants = await tx.lensVariant.findMany({
    where: { modelId: { in: [...new Set(pieces.map(item => item.modelId))] } },
    include: { model: true },
  });
  const byPower = new Map(variants.map(variant => [`${variant.modelId}:${Number(variant.power)}`, variant]));
  for (const [linePosition, item] of pieces.entries()) {
    const variant = byPower.get(`${item.modelId}:${item.power}`);
    if (!variant) throw new HttpError(404, "Không tìm thấy độ của mẫu lens đã chọn");
    if (!variant.model.isActive) throw new HttpError(409, "Mẫu lens đã ngừng bán");
    if (variant.model.price === null) throw new HttpError(409, `${variant.model.name} chưa có giá bán. Điền giá trong Kho lens trước khi tạo đơn.`);
    const count = (piecesByVariant.get(variant.id) ?? 0) + item.quantity;
    if (count > MAX_INT) throw new HttpError(400, "Tổng số chiếc của một độ lens vượt giới hạn");
    piecesByVariant.set(variant.id, count);
    const unitPrice = item.unitPrice ?? variant.model.price;
    subtotal += unitPrice * item.quantity;
    lines.push({
      variantId: variant.id, quantity: item.quantity, unitPrice, unitCost: variant.model.costPrice,
      isFree: item.isFree, eye: item.eye, pairGroup: item.pairGroup, linePosition,
    });
  }
  subtotal = Math.round(subtotal);
  if (subtotal > MAX_INT) throw new HttpError(400, "Tổng tiền hàng vượt giới hạn");
  return {
    lines,
    fields: {
      customerId: customer.id, subtotal, trackingCode: input.trackingCode || null,
      packed: input.packed, sale: input.sale, buyTwoGetOne: input.buyTwoGetOne, shippingFee: input.shippingFee,
    },
  };
}

orders.post("/", async (request, response) => {
  const parsed = readOrder(request.body);
  const { input, gifts } = parsed;
  const order = await db.$transaction(async tx => {
    const { lines, fields } = await prepareOrder(tx, parsed);
    const created = await tx.order.create({
      data: {
        ...fields, status: input.draft ? "DRAFT" : "PENDING", createdBy: response.locals.actor.name,
        note: input.note, orderDate: new Date(input.orderDate ?? vnDate()),
        items: { createMany: { data: lines } },
        gifts: { create: gifts },
      },
      include: { items: true, gifts: true },
    });
    const code = `LH${1000 + created.id}`;
    await tx.order.update({ where: { id: created.id }, data: { code } });
    if (!input.draft) {
      await syncLens(tx, { ...created, code }, true);
      await syncGifts(tx, created, true);
    }
    return tx.order.findUniqueOrThrow({ where: { id: created.id }, include });
  });
  response.status(201).json(order);
});

// Goods that have left the shop cannot be rewritten, so only these can be edited.
const editable: OrderStatus[] = ["DRAFT", "PENDING"];

// Replaces the products of an order. Stock moves only by the difference with what the order already holds.
// A pending order is edited in place; an exchange does the same to a delivered order and keeps a record of it.
async function rewriteOrder(request: Request, response: Response, mode: "edit" | "exchange") {
  const id = idParam.parse(request.params.id);
  const parsed = readOrder(request.body);
  const { input, gifts } = parsed;
  const actor: string = response.locals.actor.name;
  const order = await db.$transaction(async tx => {
    const locked = await lockOrderRow(tx, id);
    if (!locked) throw new HttpError(404, "Không tìm thấy đơn hàng");
    if (mode === "edit" && !editable.includes(locked.status)) throw new HttpError(409, "Chỉ sửa được đơn nháp hoặc đơn chờ xác nhận.");
    if (mode === "exchange" && locked.status !== "DELIVERED") throw new HttpError(409, "Chỉ đổi hàng được với đơn đã giao.");
    const previous = await tx.order.findUniqueOrThrow({
      where: { id }, include: { ...stockOrderRelations, items: { include: { variant: { include: { model: true } } }, orderBy: { linePosition: "asc" } } },
    });
    const { lines, fields } = await prepareOrder(tx, parsed, previous.gifts.map(gift => gift.accessoryId));
    const reserved = locked.status !== "DRAFT";
    if (reserved) await syncGifts(tx, previous, false);
    if (mode === "exchange") {
      await tx.orderExchange.create({
        data: {
          orderId: id, createdBy: actor, reason: input.reason || null,
          previous: {
            subtotal: previous.subtotal, shippingFee: previous.shippingFee,
            items: previous.items.map(item => ({
              name: item.variant.model.name, sku: item.variant.model.sku, power: Number(item.variant.power),
              quantity: item.quantity, unitPrice: item.unitPrice, isFree: item.isFree,
            })),
          },
        },
      });
    }
    await tx.orderItem.deleteMany({ where: { orderId: id } });
    await tx.orderGift.deleteMany({ where: { orderId: id } });
    const updated = await tx.order.update({
      where: { id },
      data: {
        ...fields, updatedBy: actor,
        note: input.note ?? null,
        orderDate: mode === "edit" && input.orderDate ? new Date(input.orderDate) : undefined,
        items: { createMany: { data: lines } },
        gifts: { create: gifts },
      },
      include: { items: true, gifts: true },
    });
    if (reserved) {
      await syncLens(tx, updated, true, mode === "exchange");
      await syncGifts(tx, updated, true);
    }
    return tx.order.findUniqueOrThrow({ where: { id }, include });
  });
  response.json(order);
}

orders.patch("/:id", (request, response) => rewriteOrder(request, response, "edit"));
orders.post("/:id/exchange", (request, response) => rewriteOrder(request, response, "exchange"));

const statusIn = z.object({
  status: z.enum(["DRAFT", "PENDING", "DELIVERED", "CANCELLED", "RETURNED"]),
  packed: z.boolean().optional(),
  trackingCode: z.string().trim().max(100).optional(),
});

async function lockOrderRow(tx: Prisma.TransactionClient, id: number) {
  const [order] = await tx.$queryRaw<{ status: OrderStatus }[]>`SELECT status FROM "Order" WHERE id = ${id} FOR UPDATE`;
  return order;
}

const stockOrderRelations = { items: true, gifts: true } as const;

async function updateOrderStatus(
  tx: Prisma.TransactionClient, order: Prisma.OrderGetPayload<{ include: typeof stockOrderRelations }>,
  status: OrderStatus, details: { packed?: boolean; trackingCode?: string; updatedBy: string },
) {
  if (status !== order.status) {
    const closed = status === "CANCELLED" || status === "RETURNED";
    if (order.status === "DRAFT" && !closed) {
      const archived = await tx.lensVariant.findFirst({
        where: { id: { in: order.items.map(item => item.variantId) }, model: { isActive: false } },
        select: { id: true },
      });
      if (archived) throw new HttpError(409, "Đơn nháp có mẫu lens đã xóa khỏi kho.");
    }
    await syncLens(tx, order, !closed);
    if (closed || order.status === "DRAFT") await syncGifts(tx, order, !closed);
  }
  return tx.order.update({
    where: { id: order.id },
    data: {
      status, packed: details.packed, updatedBy: details.updatedBy,
      // Omitted means "leave as is"; an empty box clears the code.
      trackingCode: details.trackingCode === undefined ? undefined : details.trackingCode || null,
      deliveredAt: status === "DELIVERED" ? order.deliveredAt ?? new Date() : undefined,
    },
  });
}

orders.patch("/:id/status", async (request, response) => {
  const { status, packed, trackingCode } = statusIn.parse(request.body);
  const id = idParam.parse(request.params.id);
  const result = await db.$transaction(async tx => {
    const locked = await lockOrderRow(tx, id);
    if (!locked) throw new HttpError(404, "Không tìm thấy đơn hàng");
    if (status !== locked.status && !transitions[locked.status].includes(status)) {
      throw new HttpError(409, "Không thể chuyển đơn sang trạng thái này");
    }
    const order = await tx.order.findUniqueOrThrow({ where: { id }, include: stockOrderRelations });
    return updateOrderStatus(tx, order, status, { packed, trackingCode, updatedBy: response.locals.actor.name });
  });
  response.json(result);
});
