const assert = require("node:assert/strict");
const { spawn, execFileSync } = require("node:child_process");
const { randomUUID } = require("node:crypto");
const { existsSync } = require("node:fs");
const { createServer } = require("node:net");
const { once } = require("node:events");
const { setTimeout: delay } = require("node:timers/promises");
const { test } = require("node:test");
const { PrismaClient } = require("@prisma/client");

if (existsSync(".env")) process.loadEnvFile(".env");

test("WULENS API keeps orders, stock and reports consistent", async t => {
  const url = new URL(process.env.DATABASE_URL);
  assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(url.hostname), "Use a local PostgreSQL database");
  const schema = "wulens_test_" + randomUUID().replaceAll("-", "");
  url.searchParams.set("schema", schema);
  const database = new PrismaClient({ datasourceUrl: url.toString() });
  const socket = createServer().listen(0, "127.0.0.1");
  await once(socket, "listening");
  const port = socket.address().port;
  await new Promise((resolve, reject) => socket.close(error => error ? reject(error) : resolve()));
  const secret = randomUUID();
  const cronSecret = randomUUID();
  const headers = { "Content-Type": "application/json", "X-WULENS-Lens-Unit": "piece", Authorization: "Basic " + Buffer.from("qa:" + secret).toString("base64") };
  const env = { ...process.env, NODE_ENV: "production", DATABASE_URL: url.toString(), PORT: String(port), API_HOST: "127.0.0.1", WULENS_USER: "qa", WULENS_PASSWORD: secret,
    CRON_SECRET: cronSecret };
  const base = `http://127.0.0.1:${port}/api`;
  let processApi;

  t.after(async () => {
    if (processApi?.exitCode === null && processApi.signalCode === null) {
      const exited = once(processApi, "exit");
      processApi.kill();
      await exited;
    }
    try {
      // The schema name is generated locally and contains only ASCII letters, digits and underscores.
      await database.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    } finally {
      await database.$disconnect();
    }
  });

  execFileSync("./node_modules/.bin/prisma", ["migrate", "deploy"], { env, stdio: "pipe" });
  processApi = spawn("./node_modules/.bin/tsx", ["src/index.ts"], { env, stdio: ["ignore", "ignore", "inherit"] });

  const send = (path, method = "GET", body) => fetch(base + path, {
    method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(5000),
  });
  async function call(path, method, body, expected = 200) {
    const response = await send(path, method, body);
    const result = await response.json();
    assert.equal(response.status, expected, `${method ?? "GET"} ${path} ${JSON.stringify(result)}`);
    return result;
  }
  for (let attempt = 0; ; attempt++) {
    try {
      assert.equal((await fetch(base + "/dashboard")).status, 401);
      break;
    } catch (error) {
      if (attempt >= 30 || processApi.exitCode !== null) throw error;
      await delay(100);
    }
  }

  const model = await call("/stock/models", "POST", {
    warehouse: "V1",
    name: "Lens thử", sku: "QA-001", price: 120000,
    powers: [{ power: -2, quantity: 4 }, { power: -3, quantity: 0 }],
  });
  const gift = await database.accessory.create({ data: { name: "Quà thử", quantity: 2 } });
  const variant = model.variants.find(item => item.power === "-2").id;
  const currentStock = async () => ({
    lens: (await database.lensVariant.findUniqueOrThrow({ where: { id: variant } })).quantity,
    gifts: (await database.accessory.findUniqueOrThrow({ where: { id: gift.id } })).quantity,
  });
  const orderBody = {
    customer: { name: "Khách thử", phone: "0900000001" },
    shippingFee: 25000,
    giftIds: [gift.id],
    items: [{ modelId: model.id, power: -2, quantity: 2 }],
  };
  const createOrder = (data = {}, code = 201) => call("/orders", "POST", { ...orderBody, ...data }, code);
  const change = (id, status, code = 200) => call(`/orders/${id}/status`, "PATCH", { status }, code);
  const movement = (type, lines, code = 200) => call("/stock/movements", "POST", { type, lines, warehouse: "V1" }, code);

  await t.test("validation errors and insufficient stock roll back without stopping the service", async () => {
    const before = await currentStock();
    const oldClient = await fetch(base + "/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: headers.Authorization },
      body: JSON.stringify(orderBody),
    });
    assert.equal(oldClient.status, 409);
    assert.match((await oldClient.json()).error, /tải lại trang/);
    await movement("IN", [], 400);
    await movement("OUT", [{ modelId: model.id, power: -2, quantity: 1 }, { modelId: model.id, power: -3, quantity: 1 }], 409);
    await createOrder({ items: [{ modelId: model.id, power: -2, quantity: 20 }] }, 409);
    await createOrder({ customer: { name: "   ", phone: "0900000001" } }, 400);
    await call("/orders?month=2026-13", "GET", undefined, 400);
    await call("/orders/999999", "GET", undefined, 404);
    await call("/dashboard");
    assert.deepEqual(await currentStock(), before);
    assert.equal(await database.order.count(), 0);
    assert.equal(await database.stockMovement.count(), 1);
    assert.equal((await call("/stock/models?status=low")).models.length, 1);
  });

  const draft = await createOrder({ draft: true });
  await t.test("the draft reserves lens and gifts on confirmation exactly once", async () => {
    assert.deepEqual(await currentStock(), { lens: 4, gifts: 2 });
    const results = await Promise.all([change(draft.id, "PENDING"), change(draft.id, "PENDING")]);
    assert.ok(results.every(order => order.status === "PENDING"));
    assert.deepEqual(await currentStock(), { lens: 2, gifts: 1 });
    assert.equal(await database.stockMovement.count({ where: { orderId: draft.id, type: "OUT" } }), 1);
    assert.equal((await call("/orders?status=draft")).orders.length, 0);
  });

  await t.test("delivery time, month filter and dashboard agree", async () => {
    const month = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit",
    }).format(new Date());
    await change(draft.id, "SHIPPING", 400);
    const delivered = await change(draft.id, "DELIVERED");
    await delay(20);
    assert.equal((await change(draft.id, "DELIVERED")).deliveredAt, delivered.deliveredAt);
    assert.equal((await call(`/orders?month=${month}`)).orders[0].id, draft.id);
    assert.equal((await call("/dashboard")).revenue, 240000);
    assert.equal((await call("/reports/revenue")).total, 240000);
    const cases = [
      ["2026-11-30T16:59:59.999Z", 2026, "2026-11"],
      ["2026-11-30T17:00:00.000Z", 2026, "2026-12"],
      ["2026-12-31T16:59:59.999Z", 2026, "2026-12"],
      ["2026-12-31T17:00:00.000Z", 2027, "2027-01"],
    ];
    for (const [utc, year, expected] of cases) {
      await database.order.update({ where: { id: draft.id }, data: { deliveredAt: new Date(utc) } });
      const report = await call(`/reports/revenue?year=${year}`);
      assert.equal(report.months[0].month, expected);
      assert.equal(report.total, 240000);
    }
  });

  await t.test("competing cancellation and return restore stock once", async () => {
    await change(draft.id, "RETURNED");
    assert.deepEqual(await currentStock(), { lens: 4, gifts: 2 });
    assert.equal((await call(`/customers/${draft.customerId}`)).totalValue, 0);
    assert.equal((await call("/reports/revenue?year=2027")).total, 0);
    const next = await createOrder();
    const results = await Promise.all([
      send(`/orders/${next.id}/status`, "PATCH", { status: "CANCELLED" }),
      send(`/orders/${next.id}/status`, "PATCH", { status: "RETURNED" }),
    ]);
    assert.deepEqual(results.map(result => result.status).sort(), [200, 409]);
    assert.deepEqual(await currentStock(), { lens: 4, gifts: 2 });
    assert.equal(await database.stockMovement.count({ where: { orderId: next.id, type: "IN" } }), 1);
    await change(next.id, "PENDING", 409);
  });

  await t.test("a legacy draft with no stock deduction does not inflate stock when cancelled", async () => {
    const legacy = await createOrder({ draft: true });
    await database.order.update({ where: { id: legacy.id }, data: { status: "PENDING" } });
    await change(legacy.id, "CANCELLED");
    assert.deepEqual(await currentStock(), { lens: 4, gifts: 2 });
  });

  await t.test("unavailable gifts roll back the lens deduction", async () => {
    await database.accessory.update({ where: { id: gift.id }, data: { quantity: 0 } });
    await createOrder({}, 409);
    assert.deepEqual(await currentStock(), { lens: 4, gifts: 0 });
    const existing = await createOrder({ draft: true });
    await change(existing.id, "PENDING", 409);
    assert.equal((await call(`/orders/${existing.id}`)).status, "DRAFT");
    assert.deepEqual(await currentStock(), { lens: 4, gifts: 0 });
  });

  await t.test("rejects inventory overflow without partial updates or HTTP 500", async () => {
    const max = 2147483647;
    await database.accessory.update({ where: { id: gift.id }, data: { quantity: 2 } });
    const order = await createOrder();
    assert.equal(order.gifts[0].stockDeducted, true);
    const line = { modelId: model.id, power: -2, quantity: max - 2 };
    await movement("IN", [line]);
    await movement("IN", [{ ...line, quantity: 1 }], 409);
    await movement("IN", [{ ...line, power: -3, quantity: 1 }]);
    assert.equal((await call("/dashboard")).totalPieces, max + 1);
    await change(order.id, "CANCELLED", 409);
    assert.deepEqual(await currentStock(), { lens: max, gifts: 1 });
    assert.equal((await call(`/orders/${order.id}`)).status, "PENDING");

    await movement("OUT", [{ ...line, quantity: 2 }]);
    await database.accessory.update({ where: { id: gift.id }, data: { quantity: max } });
    await change(order.id, "CANCELLED", 409);
    assert.deepEqual(await currentStock(), { lens: max - 2, gifts: max });
    await database.accessory.update({ where: { id: gift.id }, data: { quantity: 1 } });
    await change(order.id, "CANCELLED");
    assert.deepEqual(await currentStock(), { lens: max, gifts: 2 });
  });

  await t.test("stock history filters by Vietnamese calendar day and never splits a day's movements", async () => {
    const history = "/stock/movements/history";
    await database.stockMovement.createMany({ data: [
      { variantId: variant, type: "IN", quantity: 7, createdAt: new Date("2024-10-01T16:59:59.999Z") },
      { variantId: variant, type: "OUT", quantity: 3, createdAt: new Date("2024-10-01T17:00:00.000Z") },
      ...Array.from({ length: 101 }, () => ({
        variantId: variant, type: "IN", quantity: 2, createdAt: new Date("2024-10-02T01:00:00Z"),
      })),
      ...Array.from({ length: 15 }, (_, index) => ({
        variantId: variant, type: "IN", quantity: 1, createdAt: new Date(Date.UTC(2024, 8, 30 - index, 6)),
      })),
    ] });

    const matchingDay = await call(`${history}?date=2024-10-02`);
    assert.deepEqual(matchingDay.groups.map(group => [group.type, group.quantity]), [["IN", 202], ["OUT", 3]]);
    assert.equal(matchingDay.groups[0].movements.length, 101);
    assert.equal(matchingDay.groups[0].movements[0].variant.model.sku, "QA-001");
    assert.equal(matchingDay.nextBefore, null);
    assert.deepEqual((await call(`${history}?date=2024-10-02&type=OUT`)).groups.map(group => group.type), ["OUT"]);
    assert.equal((await call(`${history}?date=2024-10-01&type=IN`)).groups[0].quantity, 7);
    assert.deepEqual(await call(`${history}?date=2024-10-01&type=OUT`), { groups: [], nextBefore: null });
    await call(`${history}?date=2024-02-30`, "GET", undefined, 400);

    const firstPage = await call(`${history}?before=2024-10-03&type=IN`);
    assert.equal(firstPage.groups.length, 15);
    assert.equal(firstPage.groups[0].movements.length, 101);
    const secondPage = await call(`${history}?before=${firstPage.nextBefore}&type=IN`);
    assert.equal(secondPage.groups.length, 2);
    assert.ok(secondPage.groups[0].date < firstPage.groups.at(-1).date);
    assert.equal(secondPage.nextBefore, null);
  });

  await t.test("calendar grouping keeps daily numbers and packing while one piece moves through stock", async () => {
    const pieceModel = await call("/stock/models", "POST", {
      warehouse: "V1",
      name: "Lens lẻ", sku: "QA-PIECE", price: 140000.5,
      powers: [{ power: 0, quantity: 3 }],
    });
    const input = { giftIds: [], items: [{ modelId: pieceModel.id, power: 0, quantity: 1 }] };
    const first = await createOrder({ ...input, orderDate: "2024-12-31" });
    assert.equal(first.packed, false);
    assert.equal(first.items[0].quantity, 1);
    assert.equal(first.items[0].unitPrice, 140000.5);
    assert.equal(first.subtotal, 140001);
    const second = await createOrder({ ...input, orderDate: "2024-12-31", packed: true });
    const older = await createOrder({ ...input, orderDate: "2024-01-01" });
    const nextYear = await createOrder({ ...input, orderDate: "2025-01-01", draft: true });
    const beforeUpdate = await database.lensVariant.findUniqueOrThrow({ where: { id: pieceModel.variants[0].id } });
    assert.equal(beforeUpdate.quantity, 0);

    const updated = await call(`/orders/${first.id}/status`, "PATCH", { status: "PENDING", packed: true });
    assert.equal(updated.packed, true);
    assert.equal((await call(`/orders/${first.id}`)).packed, true);
    assert.equal((await database.lensVariant.findUniqueOrThrow({ where: { id: beforeUpdate.id } })).quantity, 0);
    await change(first.id, "CANCELLED");
    assert.equal((await database.lensVariant.findUniqueOrThrow({ where: { id: beforeUpdate.id } })).quantity, 1);

    const day = await call("/orders?date=2024-12-31");
    assert.deepEqual(day.orders.map(order => [order.id, order.dailyNumber, order.dailyTotal]),
      [[first.id, 1, 2], [second.id, 2, 2]]);
    assert.equal(day.summary.total, 2);
    assert.ok(day.summary.today > 0);
    assert.deepEqual((await call("/orders?month=2024-12")).orders.map(order => order.id), [first.id, second.id]);
    assert.deepEqual((await call("/orders?year=2024")).orders.map(order => order.id), [first.id, second.id, older.id]);
    const filtered = await call(`/orders?year=2024&q=${second.code}`);
    assert.deepEqual(filtered.orders.map(order => [order.id, order.dailyNumber]), [[second.id, 2]]);
    assert.deepEqual((await call("/orders?year=2025&status=draft")).orders.map(order => order.id), [nextYear.id]);
    const clamped = await call("/orders?year=2024&page=9");
    assert.deepEqual([clamped.page, clamped.pages, clamped.count, clamped.orders.length], [1, 1, 3, 3]);
    await call("/orders?date=2024-02-30", "GET", undefined, 400);
  });

  await t.test("promotion pools paid pieces, keeps pair and eye labels, and restores free lens and accessories", async () => {
    const first = await call("/stock/models", "POST", {
      warehouse: "V1",
      name: "Lens sale A", sku: "QA-SALE-A", price: 95000,
      powers: [{ power: -2, quantity: 11 }, { power: -3, quantity: 12 }],
    });
    const second = await call("/stock/models", "POST", {
      warehouse: "V1",
      name: "Lens sale B", sku: "QA-SALE-B", price: 89000,
      powers: [{ power: 0, quantity: 11 }],
    });
    const accessory = await database.accessory.create({ data: { name: "Phụ kiện sale", quantity: 11 } });
    const accessoryStock = async () => (await database.accessory.findUniqueOrThrow({ where: { id: accessory.id } })).quantity;
    const variantStocks = async () => (await database.lensVariant.findMany({
      where: { modelId: { in: [first.id, second.id] } }, orderBy: { id: "asc" },
    })).map(variant => variant.quantity);
    const a = { modelId: first.id, power: -2 };
    const b = { modelId: first.id, power: -3 };
    const c = { modelId: second.id, power: 0 };
    const sale = {
      sale: true, buyTwoGetOne: true, giftIds: [accessory.id], shippingFee: 25000,
      items: [
        { ...a, quantity: 1, eye: "LEFT", pairGroup: 1, unitPrice: 70000 },
        { ...b, quantity: 1, eye: "RIGHT", pairGroup: 1, unitPrice: 70000 },
        { ...c, quantity: 1, unitPrice: 65000 },
        { ...a, quantity: 1, unitPrice: 70000 },
        { ...c, quantity: 1, unitPrice: 65000 },
      ],
      freePairs: [{ left: c, right: b }],
    };
    await createOrder({ ...sale, freePairs: [] }, 400);
    await createOrder({ ...sale, buyTwoGetOne: false }, 400);
    await createOrder({ ...sale, items: sale.items.map((item, index) => index ? item : { ...item, unitPrice: undefined }) }, 400);
    await createOrder({ ...sale, items: sale.items.map((item, index) => index ? item : { ...item, eye: "RIGHT" }) }, 400);
    assert.deepEqual(await variantStocks(), [11, 12, 11]);

    const order = await createOrder(sale);
    assert.equal(order.sale, true);
    assert.equal(order.buyTwoGetOne, true);
    assert.equal(order.subtotal, 340000);
    assert.equal(order.subtotal + order.shippingFee, 365000);
    assert.deepEqual(order.items.filter(item => item.pairGroup === 1).map(item => item.eye), ["LEFT", "RIGHT"]);
    assert.deepEqual(order.items.filter(item => item.isFree).map(item => [item.pairGroup, item.eye, item.unitPrice]),
      [[2, "LEFT", 0], [2, "RIGHT", 0]]);
    assert.deepEqual(await variantStocks(), [9, 10, 8]);
    assert.equal(await accessoryStock(), 10);
    assert.equal((await call("/stock/accessories")).find(item => item.id === accessory.id).state, "low");
    const delivered = await change(order.id, "DELIVERED");
    const month = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit" })
      .format(new Date(delivered.deliveredAt));
    assert.equal((await call(`/reports/revenue?year=${month.slice(0, 4)}`)).months.find(row => row.month === month).revenue, 340000);
    await change(order.id, "RETURNED");
    assert.deepEqual(await variantStocks(), [11, 12, 11]);
    assert.equal(await accessoryStock(), 11);
    const accessoryMoves = await database.accessoryMovement.findMany({ where: { orderId: order.id }, orderBy: { id: "asc" } });
    assert.deepEqual(accessoryMoves.map(row => [row.type, row.quantity]), [["OUT", 1], ["IN", 1]]);
  });

  await t.test("movement accepts accessories alone and rolls back mixed transactions when stock is short", async () => {
    const accessory = await database.accessory.create({ data: { name: "Phụ kiện kho thử", quantity: 9 } });
    const inventory = async () => (await call("/stock/accessories")).find(item => item.id === accessory.id);
    const move = (type, quantity, lines, code = 200) => call("/stock/movements", "POST", {
      type, lines, warehouse: "V1", accessories: [{ accessoryId: accessory.id, quantity }],
    }, code);
    assert.equal((await inventory()).state, "low");
    await move("IN", 2);
    assert.equal((await inventory()).state, "ok");
    const before = await currentStock();
    await move("OUT", 12, [{ modelId: model.id, power: -2, quantity: 1 }], 409);
    assert.deepEqual(await currentStock(), before);
    assert.equal((await inventory()).quantity, 11);
    await move("OUT", 1);
    assert.equal((await inventory()).quantity, 10);
    assert.equal((await inventory()).state, "low");
    await movement("OUT", [{ modelId: model.id, power: -9.35, quantity: 1 }], 409);
    assert.equal(await database.lensVariant.count({ where: { modelId: model.id, power: -9.35 } }), 0);
    const history = await call("/stock/movements/history");
    assert.ok(history.groups.find(group => group.type === "OUT").movements
      .some(row => row.accessory?.name === accessory.name && row.quantity === 1));
  });

  await t.test("warehouses scope inventory and history, while gift quantities and mixed orders remain transactional", async () => {
    const modelInput = { name: "Lens kho V2", sku: "QA-V2", price: 150000, powers: [{ power: -2, quantity: 18 }] };
    await call("/stock/models", "POST", modelInput, 400);
    const v2 = await call("/stock/models", "POST", { ...modelInput, warehouse: "V2" });
    assert.equal(v2.warehouse.code, "V2");
    const v1 = await call("/stock/models?warehouse=V1");
    assert.ok(v1.models.length > 0 && v1.models.every(item => item.warehouse.code === "V1"));
    const secondWarehouse = await call("/stock/models?warehouse=V2&q=khong-co");
    assert.deepEqual(secondWarehouse.models, []);
    assert.equal(secondWarehouse.totalPieces, 18);
    const line = { modelId: v2.id, power: -3, quantity: 11 };
    await call("/stock/movements", "POST", { type: "IN", lines: [line] }, 400);
    await movement("IN", [line], 409);
    assert.equal(await database.lensVariant.count({ where: { modelId: v2.id, power: -3 } }), 0);
    await call("/stock/movements", "POST", { type: "IN", warehouse: "V2", lines: [line] });
    assert.equal((await call("/stock/models?warehouse=V2")).totalPieces, 29);
    const history = await call("/stock/movements/history?warehouse=V2");
    assert.equal(history.groups.length, 1);
    assert.equal(history.groups[0].quantity, 29);
    assert.ok(history.groups[0].movements.every(item => item.variant.model.warehouse.code === "V2"));

    const accessory = await database.accessory.create({ data: { name: "Khay kho QA", quantity: 5 } });
    const retired = await database.accessory.create({ data: { name: "Dung dịch nhỏ mắt", quantity: 5 } });
    const before = await currentStock();
    const v2Stocks = async () => (await database.lensVariant.findMany({
      where: { modelId: v2.id }, orderBy: { power: "desc" },
    })).map(item => item.quantity);
    const body = {
      giftIds: [],
      items: [{ modelId: model.id, power: -2, quantity: 1 }, { modelId: v2.id, power: -2, quantity: 2 }],
    };
    const existing = await createOrder({ ...body, gifts: [{ accessoryId: retired.id, quantity: 2 }] });
    await database.accessory.update({ where: { id: retired.id }, data: { isActive: false } });
    assert.equal((await call("/stock/accessories")).some(item => item.id === retired.id), false);
    assert.equal((await call(`/orders/${existing.id}`)).gifts[0].accessory.name, retired.name);
    await change(existing.id, "CANCELLED");
    assert.equal((await database.accessory.findUniqueOrThrow({ where: { id: retired.id } })).quantity, 5);
    await createOrder({ ...body, gifts: [{ accessoryId: retired.id, quantity: 1 }] }, 400);
    await createOrder({ ...body, gifts: [{ accessoryId: accessory.id, quantity: 6 }] }, 409);
    assert.deepEqual(await currentStock(), before);
    assert.deepEqual(await v2Stocks(), [18, 11]);

    const order = await createOrder({ ...body, shippingFee: undefined, gifts: [
      { accessoryId: accessory.id, quantity: 3 }, { accessoryId: retired.id, quantity: 0 },
    ] });
    assert.deepEqual(order.items.map(item => item.quantity), [1, 1, 1]);
    assert.equal(order.subtotal, 420000);
    assert.equal(order.shippingFee, 0);
    assert.equal(order.gifts.length, 1);
    assert.equal(order.gifts[0].quantity, 3);
    assert.deepEqual(await v2Stocks(), [16, 11]);
    assert.equal((await database.accessory.findUniqueOrThrow({ where: { id: accessory.id } })).quantity, 2);
    await change(order.id, "CANCELLED");
    assert.deepEqual(await currentStock(), before);
    assert.deepEqual(await v2Stocks(), [18, 11]);
    assert.equal((await database.accessory.findUniqueOrThrow({ where: { id: accessory.id } })).quantity, 5);
  });

  await t.test("archiving a model hides its stock while preserving previous orders and returns", async () => {
    const target = await call("/stock/models", "POST", {
      warehouse: "V2", name: "Lens archive", sku: "QA-ARCHIVE", price: 85000,
      powers: [{ power: -2, quantity: 3 }, { power: -3, quantity: 3 }],
    });
    const items = [
      { modelId: target.id, power: -2, quantity: 1, pairGroup: 1, eye: "LEFT" },
      { modelId: target.id, power: -3, quantity: 1, pairGroup: 1, eye: "RIGHT" },
    ];
    const order = await createOrder({ items, giftIds: [] });
    const draft = await createOrder({ items, giftIds: [], draft: true });
    const before = (await call("/dashboard")).totalPieces;
    await call(`/stock/models/${target.id}/archive`, "PATCH", {});
    await call(`/stock/models/${target.id}/archive`, "PATCH", {});
    assert.deepEqual((await call("/stock/models?warehouse=V2&q=QA-ARCHIVE")).models, []);
    assert.equal((await call("/dashboard")).totalPieces, before - 4);
    await call("/stock/movements", "POST", {
      type: "IN", warehouse: "V2", lines: [{ modelId: target.id, power: -2, quantity: 1 }],
    }, 409);
    await createOrder({ items, giftIds: [] }, 409);
    await change(draft.id, "PENDING", 409);
    assert.equal((await call(`/orders/${order.id}`)).items[0].variant.model.name, "Lens archive");
    await change(order.id, "CANCELLED");
    assert.equal((await database.lensVariant.findUniqueOrThrow({ where: { id: target.variants[0].id } })).quantity, 3);
    assert.equal((await call("/dashboard")).totalPieces, before - 4);
  });

  await t.test("bulk price import previews duplicate, unmatched and invalid rows and rejects stale confirmation atomically", async () => {
    const first = await call("/stock/models", "POST", {
      warehouse: "V1", name: "Giá QA A", sku: "QA-PRICE-A", price: 0,
      powers: [{ power: -2, quantity: 0 }],
    });
    await database.lensModel.update({ where: { id: first.id }, data: { price: null } });
    const second = await call("/stock/models", "POST", {
      warehouse: "V2", name: "Giá QA B", sku: "QA-PRICE-B", price: 50000,
      powers: [{ power: -2, quantity: 0 }],
    });
    const preview = await call("/stock/prices/preview", "POST", { rows: [
      { row: 2, identifier: "QA-PRICE-A", price: "120.000,5" },
      { row: 3, identifier: "QA-PRICE-A", price: 130000 },
      { row: 4, identifier: "qa-price-a", price: 130000 },
      { row: 5, identifier: "QA-NOT-FOUND", price: 70000 },
      { row: 6, identifier: "QA-PRICE-B", price: "100.25" },
      { row: 7, identifier: "", price: "" },
    ] });
    assert.deepEqual(preview.summary, { matched: 0, unchanged: 0, duplicate: 3, unmatched: 1, invalid: 1 });
    assert.deepEqual(preview.rows.map(row => row.status), ["duplicate", "duplicate", "duplicate", "unmatched", "invalid"]);

    const valid = await call("/stock/prices/preview", "POST", {
      rows: [{ row: 2, identifier: first.sku, price: "120.000,5" }],
    });
    assert.equal(valid.rows[0].status, "matched");
    assert.equal(valid.rows[0].price, 120000.5);
    const matchedByName = await call("/stock/prices/preview", "POST", {
      rows: [{ row: 2, identifier: second.name, matchBy: "auto", price: 50000 }],
    });
    assert.equal(matchedByName.rows[0].sku, second.sku);
    assert.equal(matchedByName.rows[0].status, "unchanged");
    const applied = await call("/stock/prices", "POST", { updates: [{
      modelId: first.id, sku: first.sku, expectedPrice: null, price: 120000.5,
    }] });
    assert.deepEqual(applied, { ok: true, updated: 1 });
    assert.equal((await database.lensModel.findUniqueOrThrow({ where: { id: first.id } })).price, 120000.5);

    await database.lensModel.update({ where: { id: second.id }, data: { price: 60000 } });
    await call("/stock/prices", "POST", { updates: [
      { modelId: first.id, sku: first.sku, expectedPrice: 120000.5, price: 150000 },
      { modelId: second.id, sku: second.sku, expectedPrice: 50000, price: 70000 },
    ] }, 409);
    assert.equal((await database.lensModel.findUniqueOrThrow({ where: { id: first.id } })).price, 120000.5);
    assert.equal((await database.lensModel.findUniqueOrThrow({ where: { id: second.id } })).price, 60000);
  });

  await t.test("warehouse stock counts preview signed differences and reject stale or cross-warehouse updates", async () => {
    const counted = await call("/stock/models", "POST", {
      warehouse: "V1", name: "Kiểm kê QA", sku: "QA-COUNT",
      price: 50000, powers: [{ power: -2, quantity: 10 }, { power: -3, quantity: 5 }, { power: 0, quantity: 0 }],
    });
    const variants = await database.lensVariant.findMany({
      where: { modelId: counted.id },
    });
    const left = variants.find(variant => Number(variant.power) === -2);
    const right = variants.find(variant => Number(variant.power) === -3);
    const unchanged = variants.find(variant => Number(variant.power) === 0);
    const save = (lines, warehouse = "V1", code = 200) => call("/stock/count", "POST", {
      warehouse, reason: "Kiểm kê QA ngày hôm nay", lines,
    }, code);
    const result = await save([
      { modelId: counted.id, power: -2, expectedQuantity: 10, quantity: 7 },
      { modelId: counted.id, power: -3, expectedQuantity: 5, quantity: 9 },
      { modelId: counted.id, power: 0, expectedQuantity: 0, quantity: 0 },
    ]);
    assert.deepEqual(result, { ok: true, adjusted: 2, unchanged: 1 });
    assert.deepEqual(await database.lensVariant.findMany({
      where: { modelId: counted.id }, orderBy: { power: "desc" }, select: { quantity: true },
    }), [{ quantity: 0 }, { quantity: 7 }, { quantity: 9 }]);
    const adjustments = await database.stockMovement.findMany({
      where: { variantId: { in: [left.id, right.id, unchanged.id] }, type: "ADJUST" },
      orderBy: { id: "asc" },
    });
    assert.deepEqual(adjustments.map(move => [move.quantity, move.reason]), [
      [-3, "Kiểm kê (Kiểm kê QA ngày hôm nay): 10 → 7 chiếc"],
      [4, "Kiểm kê (Kiểm kê QA ngày hôm nay): 5 → 9 chiếc"],
    ]);
    const history = await call("/stock/movements/history?warehouse=V1&type=ADJUST");
    const countHistory = history.groups.flatMap(group => group.movements).filter(move => move.variant.model.sku === counted.sku);
    assert.deepEqual(countHistory.map(move => move.quantity), [4, -3]);
    assert.equal(history.groups.find(group => group.type === "ADJUST" && group.movements.some(move => move.variant.model.sku === counted.sku)).quantity, 7);

    await save([
      { modelId: counted.id, power: -2, expectedQuantity: 7, quantity: 8 },
      { modelId: counted.id, power: -3, expectedQuantity: 5, quantity: 10 },
    ], "V1", 409);
    assert.deepEqual(await database.lensVariant.findMany({
      where: { modelId: counted.id }, orderBy: { power: "desc" }, select: { quantity: true },
    }), [{ quantity: 0 }, { quantity: 7 }, { quantity: 9 }]);
    await save([{ modelId: counted.id, power: -2, expectedQuantity: 7, quantity: 8 }], "V2", 409);
    await save([
      { modelId: counted.id, power: -2, expectedQuantity: 7, quantity: 8 },
      { modelId: counted.id, power: -2, expectedQuantity: 7, quantity: 9 },
    ], "V1", 400);
  });

  await t.test("daily pick list groups lens by degree and lists only pending orders that are not packed", async () => {
    const pickV1 = await call("/stock/models", "POST", {
      warehouse: "V1", name: "Soạn hàng V1", sku: "QA-PICK-1", price: 50000,
      powers: [{ power: -2, quantity: 20 }],
    });
    const pickV2 = await call("/stock/models", "POST", {
      warehouse: "V2", name: "Soạn hàng V2", sku: "QA-PICK-2", price: 60000,
      powers: [{ power: -3, quantity: 20 }],
    });
    const accessory = await database.accessory.create({ data: { name: "Quà soạn QA", quantity: 5 } });
    const today = "2030-01-02";
    const mixed = await createOrder({
      orderDate: today, giftIds: [], packed: false,
      items: [
        { modelId: pickV1.id, power: -2, quantity: 1 },
        { modelId: pickV1.id, power: -2, quantity: 1 },
        { modelId: pickV2.id, power: -3, quantity: 1 },
      ],
      gifts: [{ accessoryId: accessory.id, quantity: 2 }],
    });
    const second = await createOrder({
      orderDate: today, giftIds: [], packed: false,
      items: [{ modelId: pickV2.id, power: -3, quantity: 1 }],
    });
    const alreadyPacked = await createOrder({
      orderDate: today, giftIds: [], packed: true,
      items: [{ modelId: pickV1.id, power: -2, quantity: 1 }],
    });
    const draft = await createOrder({ orderDate: today, giftIds: [], draft: true,
      items: [{ modelId: pickV1.id, power: -2, quantity: 1 }] });
    const cancelled = await createOrder({ orderDate: today, giftIds: [],
      items: [{ modelId: pickV1.id, power: -2, quantity: 1 }] });
    await change(cancelled.id, "CANCELLED");
    const delivered = await createOrder({ orderDate: today, giftIds: [],
      items: [{ modelId: pickV1.id, power: -2, quantity: 1 }] });
    await change(delivered.id, "DELIVERED");

    const all = await call(`/orders/pick-list?date=${today}`);
    assert.equal(all.orders.length, 2);
    assert.deepEqual(all.orders.map(order => order.id), [mixed.id, second.id]);
    assert.ok(!all.orders.some(order => [draft.id, cancelled.id, delivered.id, alreadyPacked.id].includes(order.id)));
    assert.equal(all.orders[0].items.find(item => item.sku === pickV1.sku).quantity, 2,
      JSON.stringify(all.orders[0].items));
    assert.equal(all.orders[0].items.find(item => item.sku === pickV2.sku).warehouse, "V2");
    assert.deepEqual(all.orders[0].gifts.map(item => [item.accessory.name, item.quantity]), [["Quà soạn QA", 2]]);
    await call("/orders/pick-list?date=2024-02-30", "GET", undefined, 400);
  });

  await t.test("a model is low only when all its degrees together have 10 pieces or fewer", async () => {
    const make = (sku, powers) => call("/stock/models", "POST", { warehouse: "V1", name: sku, sku, price: 100000, powers });
    const plenty = await make("QA-LOW-PLENTY", [{ power: -1, quantity: 6 }, { power: -2, quantity: 5 }, { power: -3, quantity: 0 }]);
    const edge = await make("QA-LOW-EDGE", [{ power: -1, quantity: 6 }, { power: -2, quantity: 4 }]);
    const empty = await make("QA-LOW-EMPTY", [{ power: -1, quantity: 0 }]);
    const states = new Map((await call("/stock/models?q=QA-LOW-")).models.map(item => [item.id, item.state]));
    assert.deepEqual([states.get(plenty.id), states.get(edge.id), states.get(empty.id)], ["ok", "low", "out"]);
    const attention = (await call("/dashboard")).low.map(item => item.name);
    assert.ok(!attention.includes("QA-LOW-PLENTY"));
  });

  await t.test("editing a pending order moves only the difference in stock and keeps drafts untouched", async () => {
    const lens = await call("/stock/models", "POST", { warehouse: "V1", name: "Sửa đơn", sku: "QA-EDIT", price: 100000, costPrice: 40000,
      powers: [{ power: -1, quantity: 5 }, { power: -2, quantity: 5 }] });
    const accessory = await database.accessory.create({ data: { name: "Quà sửa đơn", quantity: 5 } });
    const stockOf = async () => {
      const rows = await database.lensVariant.findMany({ where: { modelId: lens.id }, orderBy: { power: "desc" } });
      return [...rows.map(row => row.quantity), (await database.accessory.findUniqueOrThrow({ where: { id: accessory.id } })).quantity];
    };
    const body = (items, gifts) => ({ customer: { name: "Khách sửa", phone: "0911111111" }, shippingFee: 0, giftIds: undefined, items, gifts });
    const order = await createOrder(body([{ modelId: lens.id, power: -1, quantity: 3 }], [{ accessoryId: accessory.id, quantity: 2 }]));
    assert.equal(order.createdBy, "Chủ shop");
    assert.deepEqual(await stockOf(), [2, 5, 3]);
    const edit = (data, code = 200) => call(`/orders/${order.id}`, "PATCH", { ...orderBody, ...data }, code);
    const edited = await edit(body([{ modelId: lens.id, power: -1, quantity: 1 }, { modelId: lens.id, power: -2, quantity: 4 }],
      [{ accessoryId: accessory.id, quantity: 1 }]));
    assert.equal(edited.subtotal, 500000);
    assert.equal(edited.updatedBy, "Chủ shop");
    assert.deepEqual(await stockOf(), [4, 1, 4]);
    // Not enough stock: nothing changes.
    await edit(body([{ modelId: lens.id, power: -2, quantity: 6 }], []), 409);
    assert.deepEqual(await stockOf(), [4, 1, 4]);
    assert.equal((await call(`/orders/${order.id}`)).subtotal, 500000);
    // Cancelling afterwards returns exactly what the edited order holds.
    await change(order.id, "CANCELLED");
    assert.deepEqual(await stockOf(), [5, 5, 5]);
    await edit(body([{ modelId: lens.id, power: -1, quantity: 1 }], []), 409);

    const draft = await createOrder({ ...body([{ modelId: lens.id, power: -1, quantity: 1 }], []), draft: true });
    await call(`/orders/${draft.id}`, "PATCH", { ...orderBody, ...body([{ modelId: lens.id, power: -1, quantity: 2 }], []) });
    assert.deepEqual(await stockOf(), [5, 5, 5]);
  });

  await t.test("a delivered order can be returned for good or exchanged, and stock follows each case", async () => {
    const lens = await call("/stock/models", "POST", { warehouse: "V1", name: "Đổi hàng", sku: "QA-SWAP", price: 100000, costPrice: 40000,
      powers: [{ power: -1, quantity: 5 }, { power: -2, quantity: 5 }] });
    const stockOf = async () => (await database.lensVariant.findMany({ where: { modelId: lens.id }, orderBy: { power: "desc" } })).map(row => row.quantity);
    const body = items => ({ customer: { name: "Khách đổi", phone: "0933333333" }, shippingFee: 0, giftIds: undefined, items });
    const order = await createOrder(body([{ modelId: lens.id, power: -1, quantity: 2 }]));
    const swap = (data, code = 200) => call(`/orders/${order.id}/exchange`, "POST", { ...orderBody, ...data }, code);
    // Only delivered orders can be exchanged.
    await swap(body([{ modelId: lens.id, power: -2, quantity: 1 }]), 409);
    await change(order.id, "DELIVERED");
    assert.deepEqual(await stockOf(), [3, 5]);
    assert.equal((await call(`/orders/${order.id}`)).exchangeable, true);

    // Not enough stock for the new product: nothing changes.
    await swap({ ...body([{ modelId: lens.id, power: -2, quantity: 6 }]), reason: "Quá nhiều" }, 409);
    assert.deepEqual(await stockOf(), [3, 5]);
    assert.equal((await call(`/orders/${order.id}`)).exchanges.length, 0);

    const exchanged = await swap({ ...body([{ modelId: lens.id, power: -2, quantity: 1 }, { modelId: lens.id, power: -1, quantity: 1 }]), reason: "Sai độ" });
    // One -1 piece stays with the customer, the other comes back; one -2 piece goes out.
    assert.deepEqual(await stockOf(), [4, 4]);
    assert.equal(exchanged.status, "DELIVERED");
    assert.equal(exchanged.subtotal, 200000);
    assert.equal(exchanged.updatedBy, "Chủ shop");
    const detail = await call(`/orders/${order.id}`);
    assert.equal(detail.exchanges.length, 1);
    assert.equal(detail.exchanges[0].reason, "Sai độ");
    assert.equal(detail.exchanges[0].previous.items.length, 2);
    const reasons = (await database.stockMovement.findMany({ where: { orderId: order.id }, orderBy: { id: "asc" } })).map(move => move.reason);
    assert.ok(reasons.some(reason => reason?.startsWith("Đổi hàng đơn")));

    // Returning for good gives back exactly what the order holds now.
    await change(order.id, "RETURNED");
    assert.deepEqual(await stockOf(), [5, 5]);
    assert.equal((await call(`/orders/${order.id}`)).exchangeable, false);
    await swap(body([{ modelId: lens.id, power: -1, quantity: 1 }]), 409);
    assert.deepEqual(await stockOf(), [5, 5]);
  });

  await t.test("tracking code is only a note: saved, searchable, editable at any status, never changes the status", async () => {
    const lens = await call("/stock/models", "POST", { warehouse: "V1", name: "Vận đơn", sku: "QA-TRACK", price: 100000, powers: [{ power: -1, quantity: 5 }] });
    const code = "VD" + Date.now();
    const order = await createOrder({ customer: { name: "Khách vận đơn", phone: "0944444444" }, shippingFee: 0, giftIds: undefined,
      items: [{ modelId: lens.id, power: -1, quantity: 1 }], trackingCode: ` ${code} ` });
    assert.equal(order.trackingCode, code);
    assert.deepEqual((await call(`/orders?q=${code.toLowerCase()}`)).orders.map(row => row.id), [order.id]);
    await change(order.id, "DELIVERED");
    const withCode = await call(`/orders/${order.id}/status`, "PATCH", { status: "DELIVERED", trackingCode: code + "X" });
    assert.equal(withCode.trackingCode, code + "X");
    assert.equal((await call(`/orders/${order.id}/status`, "PATCH", { status: "DELIVERED" })).trackingCode, code + "X");
    const cleared = await call(`/orders/${order.id}/status`, "PATCH", { status: "DELIVERED", trackingCode: "" });
    assert.equal(cleared.trackingCode, null);
    assert.equal(cleared.status, "DELIVERED");
  });

  await t.test("a write sent twice with the same key is applied once, and refused offline writes are logged", async () => {
    const lens = await call("/stock/models", "POST", { warehouse: "V1", name: "Offline", sku: "QA-OFF", price: 100000, powers: [{ power: -1, quantity: 1 }] });
    const body = JSON.stringify({ customer: { name: "Khách offline", phone: "0955555555" }, shippingFee: 0, items: [{ modelId: lens.id, power: -1, quantity: 1 }] });
    const send = (key, extra = {}, payload = body) => fetch(`${base}/orders`, { method: "POST", headers: { ...headers, "Idempotency-Key": key, ...extra }, body: payload });
    const first = await send("offline-key-0001");
    assert.equal(first.status, 201);
    const created = await first.json();
    const again = await send("offline-key-0001");
    assert.equal(again.status, 201);
    assert.equal(again.headers.get("Idempotent-Replay"), "true");
    assert.equal((await again.json()).id, created.id);
    assert.equal(await database.order.count({ where: { customerId: created.customerId } }), 1);
    assert.equal((await database.lensVariant.findFirstOrThrow({ where: { modelId: lens.id } })).quantity, 0, "stock was taken once");
    // The same key cannot be reused for a different request.
    assert.equal((await fetch(`${base}/stock/count`, { method: "POST", headers: { ...headers, "Idempotency-Key": "offline-key-0001" }, body: "{}" })).status, 422);
    assert.equal((await send("bad key!")).status, 400);

    // Out of stock now: a replayed write is refused, logged, and the same answer comes back on retry.
    const refused = await send("offline-key-0002", { "X-Wulens-Replay": "1", "X-Wulens-Queued-At": String(Date.now() - 60000) },
      JSON.stringify({ ...JSON.parse(body), customer: { name: "Khách thứ hai", phone: "0966666666" } }));
    assert.equal(refused.status, 409);
    const failures = await database.syncFailure.findMany({ where: { path: "/api/orders" } });
    assert.equal(failures.length, 1);
    assert.equal(failures[0].status, 409);
    assert.equal(failures[0].actor, "Chủ shop");
    assert.ok(failures[0].queuedAt);
    assert.equal(await database.customer.count({ where: { phone: "0966666666" } }), 0, "a refused order leaves nothing behind");
    assert.equal((await send("offline-key-0002", { "X-Wulens-Replay": "1" }, body)).status, 409);
    assert.equal(await database.syncFailure.count(), 1, "the retry returns the stored answer without logging again");
  });

  await t.test("owner can export orders, customers and stock as spreadsheets; formulas are neutralised", async () => {
    const lens = await call("/stock/models", "POST", { warehouse: "V1", name: "Xuất Excel", sku: "QA-CSV", price: 100000, powers: [{ power: -1, quantity: 2 }] });
    await createOrder({ customer: { name: "=HYPERLINK(\"http://x\")", phone: "0977777777", address: "Hà Nội, Cầu Giấy" }, shippingFee: 0, giftIds: undefined,
      items: [{ modelId: lens.id, power: -1, quantity: 1 }], trackingCode: "VD-CSV" });
    const get = kind => fetch(`${base}/export/${kind}`, { headers });
    for (const kind of ["orders", "customers", "stock"]) {
      const response = await get(kind);
      assert.equal(response.status, 200, kind);
      assert.match(response.headers.get("content-disposition"), /\.csv/);
      const bytes = Buffer.from(await response.arrayBuffer());
      assert.deepEqual([...bytes.subarray(0, 3)], [0xef, 0xbb, 0xbf], "byte order mark for Excel");
      const text = bytes.toString("utf8");
      assert.ok(!text.includes("\n=") && !text.includes(",=HYPERLINK"), kind + ": no cell starts with a formula");
    }
    const orders = (await (await get("orders")).text());
    assert.ok(orders.includes("'=HYPERLINK") && orders.includes("VD-CSV") && orders.includes("Xuất Excel -1.00 x1"), orders.slice(0, 600));
    assert.equal((await get("nothing")).status, 404);
  });

  await t.test("profit uses the cost saved with each order and restock follows recent sales", async () => {
    const lens = await call("/stock/models", "POST", { warehouse: "V2", name: "Bán chạy", sku: "QA-PROFIT", price: 100000, costPrice: 40000,
      powers: [{ power: -1, quantity: 10 }] });
    const year = new Date().getFullYear();
    const before = await call(`/reports/revenue?year=${year}`);
    const order = await createOrder({ giftIds: [], items: [{ modelId: lens.id, power: -1, quantity: 8 }] });
    // A later delivery at a higher cost changes the model's average, not past orders.
    await call("/stock/movements", "POST", { type: "IN", warehouse: "V2", lines: [{ modelId: lens.id, power: -1, quantity: 2, unitCost: 80000 }] });
    assert.equal((await database.lensModel.findUniqueOrThrow({ where: { id: lens.id } })).costPrice, 60000);
    await change(order.id, "DELIVERED");
    const after = await call(`/reports/revenue?year=${year}`);
    assert.equal(after.profit.amount - before.profit.amount, 8 * 60000);
    const restock = (await call("/stock/restock")).models.find(item => item.modelId === lens.id);
    // 8 sold in 30 days needs 12 for 45 days; 4 are on the shelf.
    assert.equal(restock.suggested, 8);
  });

  await t.test("employees work with orders and stock but never see money reports or costs, and can be locked out", async () => {
    await call("/staff", "POST", { name: "Lan", username: "lan", password: "short" }, 400);
    const lan = await call("/staff", "POST", { name: "Lan", username: "Lan", password: "mat-khau-dai" }, 201);
    assert.equal(lan.passwordHash, undefined);
    await call("/staff", "POST", { name: "Lan 2", username: "lan", password: "mat-khau-dai" }, 409);
    await call("/auth/verify", "POST", { username: "lan", password: "sai-mat-khau" }, 403);
    const session = await call("/auth/verify", "POST", { username: "LAN", password: "mat-khau-dai" });
    const asLan = async (path, method = "GET", body) => {
      const response = await fetch(base + path, {
        method, headers: { ...headers, "X-WULENS-Staff": `${session.id}.${session.sessionVersion}` }, body: JSON.stringify(body),
      });
      return { status: response.status, body: await response.json() };
    };
    const stock = await asLan("/stock/models?q=QA-PROFIT");
    assert.equal(stock.status, 200);
    assert.equal(stock.body.models[0].costPrice, undefined);
    for (const path of ["/reports/revenue", "/staff", "/backup", "/export/orders", "/sync-failures"]) assert.equal((await asLan(path)).status, 403, path);
    assert.equal((await asLan(`/stock/models/${stock.body.models[0].id}/price`, "PATCH", { price: 1 })).status, 403);
    assert.equal((await asLan("/auth/verify", "POST", { username: "lan", password: "mat-khau-dai" })).status, 403);
    assert.equal((await asLan("/dashboard")).body.revenue, null);
    const made = await asLan("/orders", "POST", { ...orderBody, giftIds: [],
      items: [{ modelId: stock.body.models[0].id, power: -1, quantity: 1 }] });
    assert.equal(made.status, 201);
    assert.equal(made.body.createdBy, "Lan");
    assert.equal(made.body.items[0].unitCost, undefined);
    await call(`/staff/${lan.id}`, "PATCH", { isActive: false });
    assert.equal((await asLan("/stock/models")).status, 401);
  });

  await t.test("a downloaded backup restores into an empty database", async () => {
    const response = await send("/backup/download");
    assert.equal(response.status, 200);
    const file = Buffer.from(await response.arrayBuffer());
    const folder = require("node:fs").mkdtempSync(require("node:path").join(require("node:os").tmpdir(), "wulens-backup-"));
    const path = require("node:path").join(folder, "backup.json.gz");
    require("node:fs").writeFileSync(path, file);
    const target = new URL(url);
    const restoredSchema = schema + "_r";
    target.searchParams.set("schema", restoredSchema);
    const restored = new PrismaClient({ datasourceUrl: target.toString() });
    const targetEnv = { ...env, DATABASE_URL: target.toString() };
    try {
      execFileSync("./node_modules/.bin/prisma", ["migrate", "deploy"], { env: targetEnv, stdio: "pipe" });
      execFileSync("./node_modules/.bin/tsx", ["scripts/restore.ts", path], { env: targetEnv, stdio: "pipe" });
      for (const name of ["lensModel", "lensVariant", "order", "orderItem", "stockMovement", "customer", "staffUser", "orderExchange"]) {
        assert.equal(await restored[name].count(), await database[name].count(), name);
      }
      // New rows continue after the restored ids.
      const customer = await restored.customer.create({ data: { name: "Sau khôi phục", phone: "0922222222" } });
      assert.ok(customer.id > 1);
      // A second restore refuses to overwrite data.
      assert.throws(() => execFileSync("./node_modules/.bin/tsx", ["scripts/restore.ts", path], { env: targetEnv, stdio: "pipe" }));
    } finally {
      await restored.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${restoredSchema}" CASCADE`);
      await restored.$disconnect();
      require("node:fs").rmSync(folder, { recursive: true, force: true });
    }
  });
});
