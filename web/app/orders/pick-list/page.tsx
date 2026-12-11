import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeading } from "@/components/PageHeading";
import { STATUS, power } from "@/lib/format";
import { Field } from "@/components/Fields";

type PickOrder = {
  id: number;
  code: string | null;
  status: string;
  packed: boolean;
  customer: { name: string };
  items: { name: string; sku: string; warehouse: string; power: number; quantity: number; freeQuantity: number }[];
  gifts: { quantity: number; accessory: { name: string } }[];
};
type PickList = { date: string; orders: PickOrder[] };

function validDate(value?: string) {
  if (!value || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export default async function PickListPage({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date: requestedDate } = await searchParams;
  const query = new URLSearchParams();
  if (requestedDate && validDate(requestedDate)) query.set("date", requestedDate);
  const data = await api<PickList>(`/orders/pick-list?${query}`);

  return <div className="stack">
    <PageHeading title="Danh sách soạn đơn" back={{ href: "/orders", label: "Đơn hàng" }} />
    <form action="/orders/pick-list" className="card flex flex-wrap items-end gap-3">
      <Field label="Ngày đặt"><input name="date" type="date" defaultValue={data.date} required /></Field>
      <button className="btn-soft" type="submit">Xem danh sách</button>
    </form>
    <p className="muted">{data.orders.length} đơn chờ xác nhận chưa đóng gói, đặt ngày {data.date.split("-").reverse().join("/")}.</p>
    <div className="auto-grid">
      {data.orders.map(order => {
        const [statusLabel, statusColor] = STATUS[order.status] ?? [order.status, "bg-paper text-ink"];
        return <article className="card stack" key={order.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/orders/${order.id}`} className="text-link font-semibold">{order.code ?? `Đơn #${order.id}`}</Link>
            <span className={`badge ${statusColor}`}>{statusLabel}</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b>{order.customer.name}</b>
            <span className={`badge ${order.packed ? "bg-mint text-brand" : "bg-amber text-amberInk"}`}>
              {order.packed ? "Đã gói" : "Chưa gói"}
            </span>
          </div>
          <section className="stack">
            <h2 className="text-sm font-semibold">Lens cần lấy</h2>
            <ul className="space-y-2">
              {order.items.map((item, index) => <li key={`${item.sku}:${item.power}:${index}`} className="rounded-lg bg-paper p-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <span><b>Kho {item.warehouse}</b> · {item.name} <span className="muted">({item.sku})</span></span>
                  <b className="whitespace-nowrap">{item.quantity} chiếc</b>
                </div>
                <p className="muted">Độ {power(item.power)}
                  {item.freeQuantity > 0 && ` · gồm ${item.freeQuantity} chiếc tặng`}
                </p>
              </li>)}
            </ul>
          </section>
          {order.gifts.length > 0 && <section className="stack">
            <h2 className="text-sm font-semibold">Quà kèm</h2>
            <ul className="space-y-1 text-sm">
              {order.gifts.map(gift => <li key={gift.accessory.name}>{gift.accessory.name} × {gift.quantity}</li>)}
            </ul>
          </section>}
        </article>;
      })}
    </div>
    {!data.orders.length && <p className="card muted">Không có đơn nào cần soạn trong ngày này.</p>}
  </div>;
}
