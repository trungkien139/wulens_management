import { api } from "@/lib/api";
import { OrderForm } from "@/components/OrderForms";
import { PageHeading } from "@/components/PageHeading";
import type { Accessory, LensModel } from "@/components/Fields";
import Link from "next/link";

export default async function NewOrderPage() {
  const [stock, accessories] = await Promise.all([
    api<{ models: LensModel[] }>("/stock/models"),
    api<Accessory[]>("/stock/accessories"),
  ]);
  const models = stock.models.filter(model => model.isActive && model.price !== null && model.variants.length);
  return <>
    <PageHeading title="Tạo đơn hàng" back={{ href: "/orders", label: "Đơn hàng" }} />
    {models.length ? <OrderForm models={models} accessories={accessories} /> :
      <div className="card stack"><p>Cần có mẫu lens có độ và giá bán để tạo đơn.</p><Link href="/stock" className="btn self-start">Mở Kho lens</Link></div>}
  </>;
}
