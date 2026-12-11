import Link from "next/link";
import { ArrowDownUp, ChevronRight, PackagePlus, Plus } from "lucide-react";
import { api } from "@/lib/api";
import { STATUS, vnd } from "@/lib/format";
import { PageHeading } from "@/components/PageHeading";
import { LensIris } from "@/components/LensIris";

type Dashboard = {
  revenue: number | null; growthPct: number | null; delivered: number; pending: number; totalPieces: number;
  low: { name: string; quantity: number; accessory: boolean }[];
  recent: { id: number; code: string; status: string; subtotal: number; shippingFee: number; customer: { name: string } }[];
};

export default async function DashboardPage() {
  const data = await api<Dashboard>("/dashboard");
  const metrics = [
    { value: data.pending, label: "đơn chờ xác nhận", href: "/orders?status=pending" },
    { value: data.delivered, label: "đơn đã giao", href: "/orders?status=delivered" },
    { value: data.totalPieces, label: "chiếc trong kho", href: "/stock" },
  ];

  return (
    <div className="stack">
      <PageHeading title="Tổng quan" actions={<div className="flex flex-wrap gap-2">
        <Link href="/stock/movements" className="btn-soft"><ArrowDownUp size={17} /> Nhập / xuất kho</Link>
        <Link href="/orders/new" className="btn"><Plus size={17} /> Tạo đơn hàng</Link>
      </div>} />
      <section className="hero">
        {data.revenue !== null && <>
          <p className="text-sm text-surface/80">Doanh thu tháng này</p>
          <p className="hero-total">{vnd(data.revenue)}</p>
          <p className="mt-2 text-sm text-surface/75">
            {data.growthPct !== null && <>{data.growthPct >= 0 ? "Tăng" : "Giảm"} {Math.abs(data.growthPct)}% so với tháng trước. </>}
            Tính trên đơn đã giao, chưa gồm phí vận chuyển.
          </p>
        </>}
        <div className={`grid grid-cols-3 gap-3 ${data.revenue !== null ? "mt-6 border-t border-surface/20 pt-4" : ""}`}>
          {metrics.map(metric => <Link key={metric.label} href={metric.href} className="rounded-xl hover:underline focus-visible:outline focus-visible:outline-surface">
            <span className="block font-display text-3xl font-semibold tabular-nums">{metric.value.toLocaleString("vi-VN")}</span>
            <span className="text-sm text-surface/75">{metric.label}</span>
          </Link>)}
        </div>
      </section>
      <div className="detail-grid">
        <section className="card stack">
          <div className="flex justify-between gap-2"><h2 className="section-title">Đơn hàng gần đây</h2><Link href="/orders" className="text-link">Xem tất cả</Link></div>
          {!data.recent.length && <p className="muted">Chưa có đơn nào. Bấm “Tạo đơn hàng” để bắt đầu.</p>}
          {data.recent.map(order => <Link href={`/orders/${order.id}`} key={order.id} className="detail-row">
            <div><strong>{order.customer.name}</strong><p className="muted">{order.code}</p></div>
            <span className={`badge ${STATUS[order.status][1]}`}>{STATUS[order.status][0]}</span>
            <strong className="inline-flex items-center gap-1 tabular-nums">{vnd(order.subtotal + order.shippingFee)}<ChevronRight size={15} /></strong>
          </Link>)}
        </section>
        <section className="card stack">
          <div className="flex justify-between gap-2"><h2 className="section-title">Sắp hết hàng</h2><Link href="/stock?status=low" className="text-link">Xem kho</Link></div>
          {!data.low.length && <p className="muted">Mẫu nào cũng còn trên 10 chiếc.</p>}
          {data.low.map(item => <div key={`${item.accessory}:${item.name}`} className="detail-row flex-nowrap">
            <span className="flex min-w-0 items-center gap-3">
              {!item.accessory && <LensIris name={item.name} size={32} />}
              <span className="min-w-0 truncate">{item.name}{item.accessory && " (quà tặng)"}</span>
            </span>
            <span className={`badge ${item.quantity ? "bg-amber text-amberInk" : "bg-danger/10 text-danger"}`}>{item.quantity ? `Còn ${item.quantity}` : "Hết hàng"}</span>
          </div>)}
          <Link href="/stock/restock" className="btn-soft self-start"><PackagePlus size={17} /> Gợi ý nhập hàng</Link>
        </section>
      </div>
    </div>
  );
}
