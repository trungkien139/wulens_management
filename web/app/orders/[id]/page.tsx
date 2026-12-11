import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeftRight, Pencil, Printer } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { vnd, vnDateTime } from "@/lib/format";
import { summarizeOrderLines, type OrderPiece } from "@/lib/order-lines";
import { OrderStatusForm } from "@/components/OrderForms";
import { PageHeading } from "@/components/PageHeading";
import { OrderStatusBadge, OrderStatusProvider } from "@/components/OrderStatus";

type Order = {
  id: number;
  code: string;
  status: string;
  allowedStatuses: string[];
  orderDate: string;
  deliveredAt: string | null;
  subtotal: number;
  shippingFee: number;
  packed: boolean;
  sale: boolean;
  buyTwoGetOne: boolean;
  note: string | null;
  trackingCode: string | null;
  editable: boolean;
  exchangeable: boolean;
  exchanges: { id: number; createdAt: string; createdBy: string | null; reason: string | null;
    previous: { subtotal: number; items: { name: string; power: number; quantity: number; isFree: boolean }[] } }[];
  createdBy: string | null;
  updatedBy: string | null;
  customer: { name: string; phone: string; address: string | null };
  items: OrderPiece[];
  gifts: { accessoryId: number; quantity: number; accessory: { name: string } }[];
};

export default async function OrderDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || Number(id) > 2147483647 || Number(id) < 1) notFound();
  const order = await api<Order>(`/orders/${id}`).catch(error => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return (
    <OrderStatusProvider key={order.id} current={order.status}>
    <div className="stack">
      <PageHeading title={`Đơn ${order.code}`} back={{ href: "/orders", label: "Đơn hàng" }}
        actions={<div className="flex flex-wrap items-center gap-2">
          <OrderStatusBadge />
          {order.editable && <Link href={`/orders/${order.id}/edit`} className="btn-soft"><Pencil size={16} aria-hidden /> Sửa đơn</Link>}
          {order.exchangeable && <Link href={`/orders/${order.id}/exchange`} className="btn-soft"><ArrowLeftRight size={16} aria-hidden /> Đổi sản phẩm</Link>}
          <Link href={`/orders/${order.id}/print`} className="btn-soft"><Printer size={16} aria-hidden /> In phiếu</Link>
        </div>} />
      <div className="detail-grid">
        <section className="card stack">
          <h2 className="section-title">Sản phẩm</h2>
          {(order.sale || order.buyTwoGetOne) && <p className="muted">
            {[order.sale && "Giá sale", order.buyTwoGetOne && "Mua 2 đôi tặng 1 đôi"].filter(Boolean).join(" · ")}
          </p>}
          {summarizeOrderLines(order.items).map(line => <div className="detail-row" key={line.key}>
            <div>
              <b>{line.description}</b>
              {!line.paired && <span className="muted"> · {line.quantity} chiếc</span>}
              {line.isFree && <span className="badge ml-2 bg-mint text-brand">Tặng</span>}
            </div>
            <b>{vnd(line.total)}</b>
          </div>)}
          {order.gifts.map(gift => <div key={gift.accessoryId} className="detail-row"><span>{gift.accessory.name} × {gift.quantity} chiếc</span><span className="muted">Quà tặng</span></div>)}
          <div className="detail-row"><span>Tiền hàng</span><span>{vnd(order.subtotal)}</span></div>
          <div className="detail-row"><span>Phí vận chuyển</span><span>{vnd(order.shippingFee)}</span></div>
          <div className="detail-row"><b>Tổng thanh toán</b><strong>{vnd(order.subtotal + order.shippingFee)}</strong></div>
        </section>
        <section className="card stack">
          <h2 className="section-title">Khách hàng</h2>
          <div><strong>{order.customer.name}</strong><p className="muted">{order.customer.phone}</p>{order.customer.address && <p>{order.customer.address}</p>}</div>
          <dl className="space-y-2">
            <div className="detail-row"><dt>Ngày đặt</dt><dd>{vnDateTime(order.orderDate, false)}</dd></div>
            {order.deliveredAt && <div className="detail-row"><dt>Đã giao lúc</dt><dd>{vnDateTime(order.deliveredAt)}</dd></div>}
            {order.trackingCode && <div className="detail-row"><dt>Mã vận đơn</dt><dd>{order.trackingCode}</dd></div>}
            <div className="detail-row"><dt>Đóng gói</dt><dd>{order.packed ? "Đã gói" : "Chưa gói"}</dd></div>
          </dl>
          {order.note && <p className="muted">{order.note}</p>}
          {(order.createdBy || order.updatedBy) && <p className="muted">
            {[order.createdBy && `Tạo bởi ${order.createdBy}`, order.updatedBy && `cập nhật bởi ${order.updatedBy}`].filter(Boolean).join(", ")}
          </p>}
        </section>
      </div>
      {order.exchanges.length > 0 && <section className="card stack">
        <h2 className="section-title">Lịch sử đổi hàng</h2>
        {order.exchanges.map(exchange => <div key={exchange.id} className="detail-row">
          <div>
            <b>{vnDateTime(exchange.createdAt)}{exchange.createdBy && `, ${exchange.createdBy}`}</b>
            {exchange.reason && <p>{exchange.reason}</p>}
            <p className="muted">Trước khi đổi: {exchange.previous.items.map(item =>
              `${item.name} ${item.power > 0 ? "+" : ""}${item.power.toFixed(2)}${item.isFree ? " (tặng)" : ""}`).join(", ")}</p>
          </div>
          <span className="muted">{vnd(exchange.previous.subtotal)}</span>
        </div>)}
      </section>}
      <OrderStatusForm id={order.id} current={order.status} packed={order.packed} trackingCode={order.trackingCode ?? ""} allowed={order.allowedStatuses} />
    </div>
    </OrderStatusProvider>
  );
}
