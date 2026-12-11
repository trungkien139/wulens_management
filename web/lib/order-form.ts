// The editable state of the order form, and how to rebuild it from a saved order.
export type Line = {
  key: number; modelId: string; pair: boolean; samePower: boolean; left: string; right: string;
  price: string; salePrice: string;
};
export type Piece = { modelId: string; power: string };
export type GiftPair = { left: Piece; right: Piece };

export type SavedItem = {
  id: number; quantity: number; unitPrice: number; isFree: boolean; eye: "LEFT" | "RIGHT" | "UNKNOWN";
  pairGroup: number | null; linePosition: number | null; variant: { power: string; model: { id: number; name: string } };
};
export type SavedOrder = {
  id: number; code: string; status: string; editable: boolean; exchangeable?: boolean; orderDate: string;
  customer: { name: string; phone: string; address: string | null };
  packed: boolean; note: string | null; trackingCode: string | null;
  shippingFee: number; sale: boolean; buyTwoGetOne: boolean;
  items: SavedItem[];
  gifts: { accessoryId: number; quantity: number; stockDeducted: boolean; accessory: { id: number; name: string; spec: string | null } }[];
};

const piece = (item: SavedItem): Piece => ({ modelId: String(item.variant.model.id), power: item.variant.power });

export function formState(order: SavedOrder) {
  const pairs = new Map<number, SavedItem[]>();
  const singles: SavedItem[] = [];
  for (const item of order.items) {
    if (item.pairGroup === null) singles.push(item);
    else pairs.set(item.pairGroup, [...(pairs.get(item.pairGroup) ?? []), item]);
  }
  const line = (item: SavedItem, key: number): Line => ({
    key, modelId: String(item.variant.model.id), pair: false, samePower: false, left: item.variant.power, right: "",
    price: order.sale ? "" : String(item.unitPrice), salePrice: order.sale ? String(item.unitPrice) : "",
  });
  const lines: Line[] = [];
  const gifts: GiftPair[] = [];
  for (const group of pairs.values()) {
    const left = group.find(item => item.eye === "LEFT") ?? group[0];
    const right = group.find(item => item.eye === "RIGHT") ?? group[1] ?? group[0];
    if (left.isFree) gifts.push({ left: piece(left), right: piece(right) });
    else lines.push({ ...line(left, lines.length), pair: true, right: right.variant.power, samePower: left.variant.power === right.variant.power });
  }
  for (const item of singles) {
    for (let count = 0; count < item.quantity; count++) lines.push(line(item, lines.length));
  }
  return {
    lines, gifts, sale: order.sale, promo: order.buyTwoGetOne,
    accessories: Object.fromEntries(order.gifts.map(gift => [gift.accessoryId, gift.quantity])) as Record<number, number>,
  };
}
export type OrderFormState = ReturnType<typeof formState>;
