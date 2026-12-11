import Link from "next/link";
import { notFound } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { STATUS, vnd } from "@/lib/format";
import { PageHeading } from "@/components/PageHeading";

type Customer = {
  name: string; phone: string; address: string | null; orderCount: number; totalValue: number; vip: boolean;
  orders: { id: number; code: string; status: string; subtotal: number; shippingFee: number }[];
};

export default async function CustomerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || Number(id) > 2147483647 || Number(id) < 1) notFound();
  const customer = await api<Customer>(`/customers/${id}`).catch(error => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return (
    <div className="stack">
      <PageHeading title={customer.name} back={{ href: "/customers", label: "Khách hàng" }}
        actions={customer.vip && <span className="badge bg-mint text-brand">Thân thiết</span>} />
      <section className="card stack">
        <p>{customer.phone}{customer.address && ` · ${customer.address}`}</p>
        <div className="detail-row"><span>{customer.orderCount} đơn còn hiệu lực</span><strong>{vnd(customer.totalValue)}</strong></div>
      </section>
      <section className="card stack">
        <h2 className="section-title">Lịch sử đơn hàng</h2>
        {customer.orders.map(order => <Link href={`/orders/${order.id}`} key={order.id} className="detail-row">
          <strong>{order.code}</strong><span className={`badge ${STATUS[order.status][1]}`}>{STATUS[order.status][0]}</span>
          <span>{vnd(order.subtotal + order.shippingFee)}</span>
        </Link>)}
      </section>
    </div>
  );
}
