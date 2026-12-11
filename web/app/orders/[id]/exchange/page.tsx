import { notFound, redirect } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { OrderForm } from "@/components/OrderForms";
import { PageHeading } from "@/components/PageHeading";
import type { Accessory, LensModel } from "@/components/Fields";
import type { SavedOrder } from "@/lib/order-form";

// Swaps the products of an order that was already delivered.
export default async function ExchangeOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^\d+$/.test(id) || Number(id) > 2147483647 || Number(id) < 1) notFound();
  const [order, stock, accessories] = await Promise.all([
    api<SavedOrder>(`/orders/${id}`).catch(error => {
      if (error instanceof ApiError && error.status === 404) notFound();
      throw error;
    }),
    api<{ models: LensModel[] }>("/stock/models"),
    api<Accessory[]>("/stock/accessories"),
  ]);
  if (!order.exchangeable) redirect(`/orders/${order.id}`);

  // The pieces the customer sends back return to stock, so they count as available for the new choice.
  const returning = new Map<string, number>();
  for (const item of order.items) {
    const key = `${item.variant.model.id}:${item.variant.power}`;
    returning.set(key, (returning.get(key) ?? 0) + item.quantity);
  }
  const models = stock.models.filter(model => model.price !== null && model.variants.length).map(model => ({
    ...model,
    variants: model.variants.map(variant => ({ ...variant, quantity: variant.quantity + (returning.get(`${model.id}:${variant.power}`) ?? 0) })),
  }));
  const heldGifts = new Map(order.gifts.map(gift => [gift.accessoryId, gift.stockDeducted ? gift.quantity : 0]));
  const gifts: Accessory[] = [
    ...accessories.map(item => ({ ...item, quantity: item.quantity + (heldGifts.get(item.id) ?? 0) })),
    ...order.gifts.filter(gift => !accessories.some(item => item.id === gift.accessoryId))
      .map(gift => ({ ...gift.accessory, quantity: gift.quantity, state: "ok" as const })),
  ];

  return <>
    <PageHeading title={`Đổi sản phẩm đơn ${order.code}`} back={{ href: `/orders/${order.id}`, label: `Đơn ${order.code}` }} />
    <p className="card muted">
      Chọn sản phẩm khách nhận lại. Lens khách trả được nhập lại kho, lens mới được xuất kho; kho chỉ cộng trừ phần
      chênh lệch giữa đơn cũ và đơn mới. Tiền hàng của đơn được tính lại theo sản phẩm mới.
    </p>
    <OrderForm key={order.id} order={order} models={models} accessories={gifts} exchange />
  </>;
}
