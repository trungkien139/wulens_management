import { notFound } from "next/navigation";
import Image from "next/image";
import { api, ApiError } from "@/lib/api";
import { vnd, vnDateTime } from "@/lib/format";
import { summarizeOrderLines } from "@/lib/order-lines";
import { PageHeading } from "@/components/PageHeading";
import { PrintButton } from "@/components/PrintButton";
import type { SavedOrder } from "@/lib/order-form";

export default async function PrintOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || Number(id) > 2147483647 || Number(id) < 1) notFound();
  const order = await api<SavedOrder & { subtotal: number }>(`/orders/${id}`).catch(error => {
    if (error instanceof ApiError && error.status === 404) notFound();
    throw error;
  });
  return <>
    <div className="no-print">
      <PageHeading title="Phiếu giao hàng" back={{ href: `/orders/${order.id}`, label: `Đơn ${order.code}` }} actions={<PrintButton />} />
    </div>
    <article className="mx-auto max-w-md rounded-2xl border border-ink/20 bg-white p-6 text-sm text-black print:max-w-none print:rounded-none print:border-0 print:p-4">
      <header className="flex items-center justify-between gap-3 border-b-2 border-black pb-3">
        <div className="flex items-center gap-2">
          <Image src="/wulens-avatar.jpg" alt="" width={40} height={40} className="rounded-full" />
          <span className="font-display text-2xl font-semibold">wu.lens</span>
        </div>
        <div className="text-right"><b className="text-lg">{order.code}</b><p>{vnDateTime(order.orderDate, false)}</p></div>
      </header>
      <section className="border-b border-black py-3">
        <p>Người nhận</p>
        <p className="text-xl font-bold">{order.customer.name}</p>
        <p className="text-lg font-bold">{order.customer.phone}</p>
        <p className="text-base">{order.customer.address || "Chưa có địa chỉ"}</p>
      </section>
      {order.trackingCode && <p className="border-b border-black py-2">Mã vận đơn: <b>{order.trackingCode}</b></p>}
      <table className="w-full border-b border-black">
        <tbody>
          {summarizeOrderLines(order.items).map(line => <tr key={line.key} className="align-top">
            <td className="py-1.5 pr-2">{line.description}{line.isFree && " (tặng)"}</td>
            <td className="whitespace-nowrap py-1.5 text-right">{line.quantity} chiếc</td>
          </tr>)}
          {order.gifts.map(gift => <tr key={gift.accessoryId}>
            <td className="py-1.5 pr-2">{gift.accessory.name} (quà)</td>
            <td className="whitespace-nowrap py-1.5 text-right">{gift.quantity} chiếc</td>
          </tr>)}
        </tbody>
      </table>
      <dl className="space-y-1 py-3">
        <div className="flex justify-between"><dt>Tiền hàng</dt><dd>{vnd(order.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Phí vận chuyển</dt><dd>{vnd(order.shippingFee)}</dd></div>
        <div className="flex justify-between text-lg font-bold"><dt>Tổng thanh toán</dt><dd>{vnd(order.subtotal + order.shippingFee)}</dd></div>
      </dl>
      {order.note && <p className="border-t border-black pt-2">Ghi chú: {order.note}</p>}
    </article>
  </>;
}
