import { Prisma, type MovementType } from "@prisma/client";
import { HttpError, idParam, lensPower, nonnegative, piecePrice, quantity, requireOwner, router, stockRange, stockState } from "../http";
import { z } from "zod";
import { dateParam, db, vnDate, vnDayStart } from "../db";
const stock = router();
export const stockRouter = stock.instance;
const warehouseCode = z.enum(["V1", "V2"]);

stock.get("/models", async (request, response) => {
  const { status, q, warehouse } = z.object({
    status: z.enum(["all", "low", "out"]).default("all"),
    q: z.string().trim().default(""),
    warehouse: warehouseCode.optional(),
  }).parse(request.query);
  const scope = { isActive: true, ...(warehouse && { warehouse: { code: warehouse } }) };
  const [models, stockTotal] = await Promise.all([
    db.lensModel.findMany({
      where: {
        ...scope,
        ...(q && { OR: [{ name: { contains: q, mode: "insensitive" } }, { sku: { contains: q, mode: "insensitive" } }] }),
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      include: { warehouse: true, variants: { orderBy: { power: "desc" } } },
    }),
    q ? db.lensVariant.aggregate({ where: { model: scope }, _sum: { quantity: true } }) : undefined,
  ]);
  const rows = models.map(model => {
    const total = model.variants.reduce((sum, variant) => sum + variant.quantity, 0);
    return { ...model, total, state: stockState(total) };
  });
  response.json({
    counts: { all: rows.length, low: rows.filter(row => row.state === "low").length, out: rows.filter(row => row.state === "out").length },
    totalPieces: stockTotal ? stockTotal._sum.quantity ?? 0 : rows.reduce((sum, row) => sum + row.total, 0),
    models: status === "all" ? rows : rows.filter(row => row.state === status),
  });
});
const modelIn = z.object({ warehouse: warehouseCode, sku:z.string().trim().min(1), name:z.string().trim().min(1), price:piecePrice, costPrice:piecePrice.optional(), lifespanMonths:quantity.default(6), imageUrl:z.string().url().optional(),
  powers:z.array(z.object({ power:lensPower, quantity:nonnegative })).default([]) });
stock.post("/models", async (q, r) => {
  const { powers, warehouse, ...data } = modelIn.parse(q.body);
  if (!r.locals.actor.owner) delete data.costPrice;
  if (new Set(powers.map(row => row.power)).size !== powers.length) {
    throw new HttpError(400, "Mỗi độ lens chỉ được khai báo một lần");
  }
  try {
    r.json(await db.lensModel.create({
      data: {
        ...data, warehouse: { connect: { code: warehouse } }, variants: { create: powers.map(({ quantity, ...power }) => ({
          ...power, quantity,
          ...(quantity > 0 && { movements: { create: { type: "IN", quantity, reason: "Tồn đầu kỳ" } } }),
        })) },
      },
      include: { variants: true, warehouse: true },
    }));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" &&
        Array.isArray(error.meta?.target) && error.meta.target.includes("sku")) {
      throw new HttpError(409, "Mã mẫu (SKU) đã được sử dụng. Vui lòng chọn mã khác.");
    }
    throw error;
  }
});
stock.patch("/models/:id/price", async (request, response) => {
  requireOwner(response);
  const id = idParam.parse(request.params.id);
  const { price, costPrice } = z.object({ price: piecePrice, costPrice: piecePrice.nullable().optional() }).parse(request.body);
  await db.lensModel.update({ where: { id, isActive: true }, data: { price, costPrice }, select: { id: true } });
  response.json({ ok: true });
});

const priceImportRows = z.object({
  rows: z.array(z.object({
    row: z.number().int().positive(),
    identifier: z.unknown(),
    matchBy: z.enum(["sku", "name", "auto"]).default("sku"),
    price: z.unknown(),
  })).max(500),
});

function importPrice(value: unknown) {
  if (typeof value === "number") {
    const result = piecePrice.safeParse(value);
    return result.success ? result.data : undefined;
  }
  if (typeof value !== "string") return undefined;
  let text = value.trim().replace(/\s+/g, "").replace(/(?:₫|đ|vnd)$/i, "");
  if (!text || !/^[\d.,]+$/.test(text)) return undefined;

  const dots = [...text.matchAll(/\./g)].length;
  const commas = [...text.matchAll(/,/g)].length;
  if (dots && commas) {
    const decimal = text.lastIndexOf(".") > text.lastIndexOf(",") ? "." : ",";
    const grouping = decimal === "." ? "," : ".";
    const escapedGrouping = grouping === "." ? "\\." : ",";
    const grouped = new RegExp(`^\\d{1,3}(?:${escapedGrouping}\\d{3})+${decimal === "." ? "\\." : ","}\\d{1,2}$`);
    if (!grouped.test(text)) return undefined;
    text = text.split(grouping).join("").replace(decimal, ".");
  } else if (dots + commas > 1) {
    const separator = dots ? "." : ",";
    const escaped = separator === "." ? "\\." : ",";
    if (!new RegExp(`^\\d{1,3}(?:${escaped}\\d{3})+$`).test(text)) return undefined;
    text = text.split(separator).join("");
  } else if (dots || commas) {
    const separator = dots ? "." : ",";
    const [whole, fraction] = text.split(separator);
    if (!whole || !fraction || fraction.length > 2) {
      if (whole && fraction?.length === 3 && /^\d{1,3}$/.test(whole)) text = whole + fraction;
      else return undefined;
    } else {
      text = `${whole}.${fraction}`;
    }
  }
  const result = piecePrice.safeParse(Number(text));
  return result.success ? result.data : undefined;
}

function importSku(value: unknown) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  return String(value).trim();
}

function importIdentifierKey(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ").trim().toLocaleUpperCase("en-US");
}

stock.post("/prices/preview", async (request, response) => {
  const { rows } = priceImportRows.parse(request.body);
  const populated = rows.map(row => ({ ...row, identifier: importSku(row.identifier) }))
    .filter(row => row.identifier || (row.price !== null && row.price !== undefined && row.price !== ""));
  const occurrences = new Map<string, number>();
  for (const row of populated) {
    if (!row.identifier) continue;
    const normalized = importIdentifierKey(row.identifier);
    occurrences.set(normalized, (occurrences.get(normalized) ?? 0) + 1);
  }
  const models = await db.lensModel.findMany({
    where: { isActive: true },
    select: { id: true, sku: true, name: true, price: true },
  });
  const bySku = new Map<string, typeof models>();
  const byName = new Map<string, typeof models>();
  for (const model of models) {
    const sku = importIdentifierKey(model.sku);
    const name = importIdentifierKey(model.name);
    bySku.set(sku, [...(bySku.get(sku) ?? []), model]);
    byName.set(name, [...(byName.get(name) ?? []), model]);
  }
  const preview = populated.map(row => {
    const key = importIdentifierKey(row.identifier);
    if (!row.identifier) return { row: row.row, identifier: "", sku: "", status: "invalid" as const, message: "Thiếu SKU hoặc tên mẫu." };
    if ((occurrences.get(key) ?? 0) > 1) {
      return { row: row.row, identifier: row.identifier, sku: "", status: "duplicate" as const, message: "Mã hoặc tên mẫu xuất hiện nhiều lần trong tệp." };
    }
    const skuMatches = bySku.get(key) ?? [];
    const nameMatches = byName.get(key) ?? [];
    const matches = row.matchBy === "sku" ? skuMatches : row.matchBy === "name" ? nameMatches
      : [...new Map([...skuMatches, ...nameMatches].map(model => [model.id, model])).values()];
    if (!matches.length) {
      const by = row.matchBy === "sku" ? "SKU" : row.matchBy === "name" ? "tên mẫu" : "SKU hoặc tên mẫu";
      return { row: row.row, identifier: row.identifier, sku: "", status: "unmatched" as const, message: `Không tìm thấy ${by} đang hoạt động.` };
    }
    if (matches.length > 1) {
      return { row: row.row, identifier: row.identifier, sku: "", status: "ambiguous" as const, message: "Mã hoặc tên khớp nhiều mẫu đang hoạt động." };
    }
    const price = importPrice(row.price);
    if (price === undefined) return { row: row.row, identifier: row.identifier, sku: "", status: "invalid" as const, message: "Giá không hợp lệ; dùng số không âm, tối đa 2 chữ số thập phân và phần lẻ phải là 0 hoặc 0,5." };
    const [model] = matches;
    return {
      row: row.row, identifier: row.identifier, sku: model.sku, modelId: model.id, name: model.name, currentPrice: model.price, price,
      status: model.price === price ? "unchanged" as const : "matched" as const,
      message: model.price === price ? "Giá không đổi." : "",
    };
  });
  response.json({
    rows: preview,
    summary: {
      matched: preview.filter(row => row.status === "matched").length,
      unchanged: preview.filter(row => row.status === "unchanged").length,
      duplicate: preview.filter(row => row.status === "duplicate").length,
      unmatched: preview.filter(row => row.status === "unmatched").length,
      invalid: preview.filter(row => row.status === "invalid" || row.status === "ambiguous").length,
    },
  });
});

const applyPrices = z.object({
  updates: z.array(z.object({
    modelId: quantity,
    sku: z.string().trim().min(1),
    expectedPrice: z.number().nullable(),
    price: piecePrice,
  })).min(1).max(500),
});

stock.post("/prices", async (request, response) => {
  requireOwner(response);
  const { updates } = applyPrices.parse(request.body);
  const skus = updates.map(update => update.sku.toLocaleUpperCase("en-US"));
  if (new Set(updates.map(update => update.modelId)).size !== updates.length ||
      new Set(skus).size !== updates.length) {
    throw new HttpError(400, "Mỗi SKU chỉ được cập nhật một lần.");
  }
  await db.$transaction(async tx => {
    const values = updates.map(update => Prisma.sql`(
      ${update.modelId}, ${update.sku}, ${update.expectedPrice}::double precision, ${update.price}::double precision
    )`);
    const changed = await tx.$queryRaw<{ id: number }[]>`
      UPDATE "LensModel" AS model
      SET price = updates.price
      FROM (VALUES ${Prisma.join(values)}) AS updates(id, sku, expected_price, price)
      WHERE model.id = updates.id
        AND model.sku = updates.sku
        AND model."isActive" = TRUE
        AND model.price IS NOT DISTINCT FROM updates.expected_price
      RETURNING model.id
    `;
    if (changed.length !== updates.length) {
      throw new HttpError(409, "Giá hoặc mẫu vừa thay đổi. Hãy tải lại tệp và xem trước lại.");
    }
  });
  response.json({ ok: true, updated: updates.length });
});

stock.patch("/models/:id/archive", async (request, response) => {
  requireOwner(response);
  const id = idParam.parse(request.params.id);
  await db.lensModel.update({ where: { id }, data: { isActive: false }, select: { id: true } });
  response.json({ ok: true });
});

const stockCountInput = z.object({
  warehouse: warehouseCode,
  reason: z.string().trim().min(1).max(500),
  lines: z.array(z.object({
    modelId: quantity,
    power: lensPower,
    expectedQuantity: nonnegative,
    quantity: nonnegative,
  })).min(1).max(5000),
});

stock.post("/count", async (request, response) => {
  const { warehouse, reason, lines } = stockCountInput.parse(request.body);
  const keys = lines.map(line => `${line.modelId}:${line.power.toFixed(2)}`);
  if (new Set(keys).size !== lines.length) throw new HttpError(400, "Mỗi độ của một mẫu lens chỉ được kiểm kê một lần.");

  const result = await db.$transaction(async tx => {
    const modelIds = [...new Set(lines.map(line => line.modelId))];
    const models = await tx.lensModel.findMany({
      where: { id: { in: modelIds }, isActive: true, warehouse: { code: warehouse } },
      select: { id: true, name: true },
    });
    if (models.length !== modelIds.length) throw new HttpError(409, `Có mẫu không hoạt động hoặc không thuộc kho ${warehouse}.`);
    const variants = await tx.lensVariant.findMany({
      where: { OR: lines.map(({ modelId, power }) => ({ modelId, power })) },
      select: { id: true, modelId: true, power: true, quantity: true },
    });
    const byPower = new Map(variants.map(variant => [`${variant.modelId}:${Number(variant.power).toFixed(2)}`, variant]));
    const changed: { variantId: number; expectedQuantity: number; quantity: number; reason: string }[] = [];
    let unchanged = 0;
    for (const line of lines) {
      const variant = byPower.get(`${line.modelId}:${line.power.toFixed(2)}`);
      if (!variant) throw new HttpError(409, `Độ ${line.power.toFixed(2)} không còn trong kho.`);
      if (variant.quantity !== line.expectedQuantity) {
        throw new HttpError(409, "Tồn kho vừa thay đổi sau khi mở màn hình kiểm kê. Tải lại và đối chiếu lại số đếm.");
      }
      const delta = line.quantity - line.expectedQuantity;
      if (!delta) {
        unchanged++;
        continue;
      }
      if (line.quantity > 2147483647 || (delta > 0 && line.expectedQuantity > 2147483647 - delta)) {
        throw new HttpError(409, "Số đếm vượt giới hạn tồn kho.");
      }
      changed.push({
        variantId: variant.id,
        expectedQuantity: line.expectedQuantity,
        quantity: line.quantity,
        reason: `Kiểm kê (${reason}): ${line.expectedQuantity} → ${line.quantity} chiếc`,
      });
    }
    if (changed.length) {
      const values = changed.map(line => Prisma.sql`(${line.variantId}, ${line.expectedQuantity}, ${line.quantity})`);
      const updated = await tx.$queryRaw<{ id: number }[]>`
        UPDATE "LensVariant" AS variant
        SET quantity = changes.quantity
        FROM (VALUES ${Prisma.join(values)}) AS changes(id, expected_quantity, quantity)
        WHERE variant.id = changes.id AND variant.quantity = changes.expected_quantity
        RETURNING variant.id
      `;
      if (updated.length !== changed.length) {
        throw new HttpError(409, "Tồn kho vừa thay đổi. Tải lại và kiểm kê lại.");
      }
      await tx.stockMovement.createMany({
        data: changed.map(line => ({
          variantId: line.variantId, type: "ADJUST" as const,
          quantity: line.quantity - line.expectedQuantity, reason: line.reason,
        })),
      });
    }
    return { adjusted: changed.length, unchanged };
  });
  response.json({ ok: true, ...result });
});

const moveIn = z.object({
  type: z.enum(["IN", "OUT"]),
  reason: z.string().trim().optional(),
  warehouse: warehouseCode.optional(),
  lines: z.array(z.object({ modelId: quantity, power: lensPower, quantity, unitCost: piecePrice.optional() })).default([]),
  accessories: z.array(z.object({ accessoryId: quantity, quantity })).default([]),
}).refine(move => move.lines.length > 0 || move.accessories.length > 0);

stock.post("/movements", async (request, response) => {
  const { type, reason, lines, accessories, warehouse } = moveIn.parse(request.body);
  if (lines.length && !warehouse) throw new HttpError(400, "Chọn kho V1 hoặc V2 cho giao dịch lens.");
  const direction = type === "IN" ? 1 : -1;
  if (new Set(lines.map(line => `${line.modelId}:${line.power}`)).size !== lines.length ||
      new Set(accessories.map(line => line.accessoryId)).size !== accessories.length) {
    throw new HttpError(400, "Mỗi độ của một mẫu lens hoặc mỗi loại phụ kiện chỉ được ghi một lần trong giao dịch.");
  }
  const costed = type === "IN" && response.locals.actor.owner ? lines.filter(line => line.unitCost !== undefined) : [];
  await db.$transaction(async tx => {
    if (warehouse && lines.length) {
      const modelIds = [...new Set(lines.map(line => line.modelId))];
      const matching = await tx.lensModel.count({ where: { id: { in: modelIds }, isActive: true, warehouse: { code: warehouse } } });
      if (matching !== modelIds.length) throw new HttpError(409, `Có mẫu lens không còn hoạt động hoặc không thuộc kho ${warehouse}.`);
    }
    if (type === "IN" && lines.length) {
      await tx.lensVariant.createMany({
        data: [...lines].sort((a, b) => a.modelId - b.modelId || a.power - b.power)
          .map(({ modelId, power }) => ({ modelId, power })),
        skipDuplicates: true,
      });
    }
    // New purchase cost = average of what is on the shelf and what just arrived.
    for (const modelId of [...new Set(costed.map(line => line.modelId))].sort((a, b) => a - b)) {
      const arriving = costed.filter(line => line.modelId === modelId);
      const [model, onHand] = await Promise.all([
        tx.lensModel.findUniqueOrThrow({ where: { id: modelId }, select: { costPrice: true } }),
        tx.lensVariant.aggregate({ where: { modelId }, _sum: { quantity: true } }),
      ]);
      const pieces = arriving.reduce((sum, line) => sum + line.quantity, 0);
      const spent = arriving.reduce((sum, line) => sum + line.quantity * line.unitCost!, 0);
      const held = onHand._sum.quantity ?? 0;
      const costPrice = model.costPrice === null ? spent / pieces : (held * model.costPrice + spent) / (held + pieces);
      await tx.lensModel.update({ where: { id: modelId }, data: { costPrice: Math.round(costPrice * 100) / 100 } });
    }
    const variants = await tx.lensVariant.findMany({
      where: { OR: lines.map(({ modelId, power }) => ({ modelId, power })) },
      select: { id: true, modelId: true, power: true, model: { select: { name: true } } },
    });
    const byPower = new Map(variants.map(variant => [`${variant.modelId}:${Number(variant.power)}`, variant]));
    const lens = lines.map(line => {
      const variant = byPower.get(`${line.modelId}:${line.power}`);
      if (!variant) throw new HttpError(409, `Độ ${line.power.toFixed(2)} chưa có trong kho.`);
      return { line, variant };
    }).sort((a, b) => a.variant.id - b.variant.id);
    const lensMovements: Prisma.StockMovementCreateManyInput[] = [];
    for (const { line, variant } of lens) {
      const delta = direction * line.quantity;
      const updated = await tx.lensVariant.updateMany({
        where: { id: variant.id, quantity: stockRange(delta) }, data: { quantity: { increment: delta } },
      });
      if (!updated.count) {
        const message = delta < 0 ? "Không đủ tồn kho" : "Nhập kho vượt giới hạn";
        throw new HttpError(409, `${message} cho ${variant.model.name} · ${line.power.toFixed(2)}.`);
      }
      lensMovements.push({ variantId: variant.id, type, quantity: line.quantity, reason,
        unitCost: response.locals.actor.owner ? line.unitCost : undefined });
    }
    if (lensMovements.length) await tx.stockMovement.createMany({ data: lensMovements });
    const accessoryMovements: Prisma.AccessoryMovementCreateManyInput[] = [];
    for (const line of [...accessories].sort((a, b) => a.accessoryId - b.accessoryId)) {
      const accessory = await tx.accessory.findUniqueOrThrow({ where: { id: line.accessoryId, isActive: true } });
      const delta = direction * line.quantity;
      const updated = await tx.accessory.updateMany({
        where: { id: accessory.id, quantity: stockRange(delta) }, data: { quantity: { increment: delta } },
      });
      if (!updated.count) {
        const message = delta < 0 ? "Không đủ tồn kho" : "Nhập kho vượt giới hạn";
        throw new HttpError(409, `${message} cho ${accessory.name}.`);
      }
      accessoryMovements.push({ accessoryId: accessory.id, type, quantity: line.quantity, reason });
    }
    if (accessoryMovements.length) await tx.accessoryMovement.createMany({ data: accessoryMovements });
  });
  response.json({ ok: true });
});
stock.get("/movements", async (request, response) => {
  const warehouse = warehouseCode.optional().parse(request.query.warehouse);
  response.json(await db.stockMovement.findMany({
    where: warehouse ? { variant: { model: { warehouse: { code: warehouse } } } } : undefined,
    take: 100,
    orderBy: { id: "desc" },
    include: { variant: { include: { model: { include: { warehouse: true } } } } },
  }));
});

const historyQuery = z.object({
  type: z.enum(["IN", "OUT", "ADJUST"]).optional(),
  warehouse: warehouseCode.optional(),
  date: dateParam.optional(),
  before: dateParam.optional(),
});
const historyDays = 15;
const historyLine = {
  id: true, type: true, quantity: true, reason: true, createdAt: true,
  variant: { select: { power: true, model: { select: { name: true, sku: true, warehouse: { select: { code: true } } } } } },
  order: { select: { id: true, code: true } },
} satisfies Prisma.StockMovementSelect;
const accessoryHistoryLine = {
  id: true, type: true, quantity: true, reason: true, createdAt: true,
  accessory: { select: { name: true, spec: true } },
  order: { select: { id: true, code: true } },
} satisfies Prisma.AccessoryMovementSelect;
type HistoryLine = Prisma.StockMovementGetPayload<{ select: typeof historyLine }>
  | Prisma.AccessoryMovementGetPayload<{ select: typeof accessoryHistoryLine }>;

stock.get("/movements/history", async (request, response) => {
  const { type, date, before, warehouse } = historyQuery.parse(request.query);
  const after = date ? vnDayStart(date) : undefined;
  const until = date ? vnDayStart(date, 1) : before ? vnDayStart(before) : undefined;
  const localDay = Prisma.sql`to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD')`;

  const result = await db.$transaction(async tx => {
    // Page by complete local days so an active day is never split across pages.
    const days = await tx.$queryRaw<{ date: string }[]>`
      SELECT DISTINCT ${localDay} AS date FROM (
        SELECT movement."createdAt", movement.type, warehouse.code
        FROM "StockMovement" movement
        JOIN "LensVariant" variant ON variant.id = movement."variantId"
        JOIN "LensModel" model ON model.id = variant."modelId"
        JOIN "Warehouse" warehouse ON warehouse.id = model."warehouseId"
        UNION ALL
        SELECT "createdAt", type, NULL::"WarehouseCode" FROM "AccessoryMovement"
      ) AS movements
      WHERE TRUE
        ${warehouse ? Prisma.sql`AND code = CAST(${warehouse} AS "WarehouseCode")` : Prisma.empty}
        ${type ? Prisma.sql`AND type = CAST(${type} AS "MovementType")` : Prisma.empty}
        ${after ? Prisma.sql`AND "createdAt" >= ${after}` : Prisma.empty}
        ${until ? Prisma.sql`AND "createdAt" < ${until}` : Prisma.empty}
      ORDER BY date DESC LIMIT ${historyDays + 1}`;
    if (!days.length) return { groups: [], nextBefore: null };

    const oldest = days[Math.min(days.length, historyDays) - 1].date;
    const where = { type, createdAt: { gte: vnDayStart(oldest), lt: vnDayStart(days[0].date, 1) } };
    const [lensRows, accessoryRows] = await Promise.all([
      tx.stockMovement.findMany({
        where: { ...where, ...(warehouse && { variant: { model: { warehouse: { code: warehouse } } } }) },
        select: historyLine,
      }),
      warehouse ? [] : tx.accessoryMovement.findMany({ where, select: accessoryHistoryLine }),
    ]);
    const rows = [...lensRows, ...accessoryRows].sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id - a.id,
    );
    const groups = new Map<string, { date: string; type: MovementType; quantity: number; movements: HistoryLine[] }>();
    for (const row of rows) {
      const day = vnDate(row.createdAt);
      const key = `${day}:${row.type}`;
      const group = groups.get(key) ?? { date: day, type: row.type, quantity: 0, movements: [] };
      group.quantity += row.type === "ADJUST" ? Math.abs(row.quantity) : row.quantity;
      group.movements.push(row);
      groups.set(key, group);
    }
    return { groups: [...groups.values()], nextBefore: days.length > historyDays ? oldest : null };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  response.json(result);
});

stock.get("/accessories", async (_q, r) => {
  const accessories = await db.accessory.findMany({ where: { isActive: true }, orderBy: { name: "asc" } });
  r.json(accessories.map(item => ({ ...item, state: stockState(item.quantity) })));
});

const salesWindow = 30;
const coverDays = 45;

// Suggests how many pieces of each degree to buy, from what sold in the last 30 days:
// enough to cover the next 45 days.
stock.get("/restock", async (_request, response) => {
  const since = new Date(vnDate());
  since.setUTCDate(since.getUTCDate() - (salesWindow - 1));
  const rows = await db.$queryRaw<{
    modelId: number; name: string; sku: string; warehouse: string; power: number; quantity: number; sold: number;
  }[]>`
    SELECT m.id AS "modelId", m.name, m.sku, w.code::text AS warehouse, v.power::float AS power, v.quantity,
           SUM(i.quantity)::int AS sold
    FROM "OrderItem" i
    JOIN "Order" o ON o.id = i."orderId"
    JOIN "LensVariant" v ON v.id = i."variantId"
    JOIN "LensModel" m ON m.id = v."modelId"
    JOIN "Warehouse" w ON w.id = m."warehouseId"
    WHERE m."isActive" AND o.status IN ('PENDING', 'DELIVERED') AND o."orderDate" >= ${since}
    GROUP BY m.id, w.code, v.id`;
  const models = new Map<number, {
    modelId: number; name: string; sku: string; warehouse: string; suggested: number;
    lines: { power: number; quantity: number; sold: number; daysLeft: number; suggested: number }[];
  }>();
  for (const { modelId, name, sku, warehouse, power, quantity, sold } of rows) {
    const suggested = Math.ceil(sold * coverDays / salesWindow) - quantity;
    if (suggested <= 0) continue;
    const model = models.get(modelId) ?? { modelId, name, sku, warehouse, suggested: 0, lines: [] };
    model.suggested += suggested;
    model.lines.push({ power, quantity, sold, daysLeft: Math.floor(quantity * salesWindow / sold), suggested });
    models.set(modelId, model);
  }
  const soonest = (model: { lines: { daysLeft: number }[] }) => Math.min(...model.lines.map(line => line.daysLeft));
  response.json({
    salesWindow, coverDays,
    models: [...models.values()]
      .map(model => ({ ...model, lines: model.lines.sort((a, b) => a.daysLeft - b.daysLeft || b.power - a.power) }))
      .sort((a, b) => soonest(a) - soonest(b) || b.suggested - a.suggested),
  });
});
