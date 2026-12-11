import { notFound, redirect } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { OrderForm } from "@/components/OrderForms";
import { PageHeading } from "@/components/PageHeading";
import type { Accessory, LensModel } from "@/components/Fields";
import type { SavedOrder } from "@/lib/order-form";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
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
  if (!order.editable) redirect(`/orders/${order.id}`);

  // A pending order already holds its pieces, so they count as available while editing it.
  const held = new Map<string, number>();
  if (order.status === "PENDING") {
    for (const item of order.items) {
      const key = `${item.variant.model.id}:${item.variant.power}`;
      held.set(key, (held.get(key) ?? 0) + item.quantity);
    }
  }
  const models = stock.models.filter(model => model.price !== null && model.variants.length).map(model => ({
    ...model,
    variants: model.variants.map(variant => ({ ...variant, quantity: variant.quantity + (held.get(`${model.id}:${variant.power}`) ?? 0) })),
  }));
  const heldGifts = new Map(order.gifts.map(gift => [gift.accessoryId, gift.stockDeducted ? gift.quantity : 0]));
  const gifts: Accessory[] = [
    ...accessories.map(item => ({ ...item, quantity: item.quantity + (heldGifts.get(item.id) ?? 0) })),
    // Gifts no longer offered stay on orders that already have them.
    ...order.gifts.filter(gift => !accessories.some(item => item.id === gift.accessoryId))
      .map(gift => ({ ...gift.accessory, quantity: gift.quantity, state: "ok" as const })),
  ];

  return <>
    <PageHeading title={`Sửa đơn ${order.code}`} back={{ href: `/orders/${order.id}`, label: `Đơn ${order.code}` }} />
    <OrderForm key={order.id} order={order} models={models} accessories={gifts} />
  </>;
}
