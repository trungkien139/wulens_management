import { HttpError, requireOwner, router } from "../http";
import { db } from "../db";

const exports_ = router();
export const exportRouter = exports_.instance;

const statusLabel: Record<string, string> = {
  DRAFT: "Nháp", PENDING: "Chờ xác nhận", SHIPPING: "Đang giao", DELIVERED: "Đã giao", CANCELLED: "Đã hủy", RETURNED: "Hoàn hàng",
};

// A cell that starts with = + - @ would run as a formula when opened in Excel, so it is shown as text.
function cell(value: unknown) {
  let text = value === null || value === undefined ? "" : value instanceof Date ? value.toISOString().slice(0, 10) : String(value);
  if (/^[=+@]/.test(text) || (/^-/.test(text) && !/^-\d+(\.\d+)?$/.test(text))) text = "'" + text;
  return /[",\n\r;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
// UTF-8 with a byte order mark, so Excel shows Vietnamese correctly.
const csv = (rows: unknown[][]) => "﻿" + rows.map(row => row.map(cell).join(",")).join("\r\n") + "\r\n";

// Owner only. A plain copy of the data that opens in Excel even if every other system is down.
exports_.get("/:kind", async (request, response) => {
  requireOwner(response);
  const kind = request.params.kind;
  let rows: unknown[][];
  if (kind === "orders") {
    const orders = await db.order.findMany({
      orderBy: [{ orderDate: "desc" }, { id: "desc" }], take: 50000,
      include: { customer: true, items: { include: { variant: { include: { model: true } } }, orderBy: { linePosition: "asc" } } },
    });
    rows = [["Mã đơn", "Ngày đặt", "Trạng thái", "Khách hàng", "Số điện thoại", "Địa chỉ", "Sản phẩm", "Tiền hàng", "Phí vận chuyển", "Tổng thanh toán", "Mã vận đơn", "Đã gói", "Ghi chú"],
      ...orders.map(order => {
        const lines = new Map<string, number>();
        for (const item of order.items) {
          const name = `${item.variant.model.name} ${Number(item.variant.power).toFixed(2)}${item.isFree ? " (tặng)" : ""}`;
          lines.set(name, (lines.get(name) ?? 0) + item.quantity);
        }
        return [order.code, order.orderDate, statusLabel[order.status] ?? order.status, order.customer.name, order.customer.phone,
          order.customer.address, [...lines].map(([name, count]) => `${name} x${count}`).join("; "), order.subtotal, order.shippingFee,
          order.subtotal + order.shippingFee, order.trackingCode, order.packed ? "Đã gói" : "Chưa gói", order.note];
      })];
  } else if (kind === "customers") {
    const customers = await db.customer.findMany({
      orderBy: { id: "asc" }, take: 50000,
      include: { _count: { select: { orders: { where: { status: "DELIVERED" } } } } },
    });
    rows = [["Mã khách", "Tên", "Số điện thoại", "Địa chỉ", "Số đơn đã giao"],
      ...customers.map(customer => [customer.code, customer.name, customer.phone, customer.address, customer._count.orders])];
  } else if (kind === "stock") {
    const variants = await db.lensVariant.findMany({
      orderBy: [{ model: { warehouse: { code: "asc" } } }, { model: { sku: "asc" } }, { power: "desc" }],
      include: { model: { include: { warehouse: true } } },
    });
    rows = [["Kho", "Mã mẫu", "Tên mẫu", "Giá bán", "Giá vốn", "Độ", "Số chiếc"],
      ...variants.map(item => [item.model.warehouse.code, item.model.sku, item.model.name, item.model.price, item.model.costPrice,
        Number(item.power).toFixed(2), item.quantity])];
  } else {
    throw new HttpError(404, "Không có loại xuất này");
  }
  response.set({
    "Content-Type": "text/csv; charset=utf-8",
    "Content-Disposition": `attachment; filename="wulens-${kind}-${new Date().toISOString().slice(0, 10)}.csv"`,
    "Cache-Control": "private, no-store",
  }).send(csv(rows));
});
