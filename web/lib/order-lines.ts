import { power } from "./format";

export type OrderPiece = {
  id: number;
  quantity: number;
  unitPrice: number;
  isFree: boolean;
  pairGroup: number | null;
  variant: { power: string; model: { id: number; name: string } };
};

export function summarizeOrderLines(items: OrderPiece[]) {
  const lines = new Map<string, OrderPiece[]>();
  for (const item of items) {
    const key = item.pairGroup == null ? `piece:${item.id}` : `pair:${item.pairGroup}:${item.isFree}`;
    const group = lines.get(key) ?? [];
    group.push(item);
    lines.set(key, group);
  }
  return [...lines].map(([key, group]) => {
    const first = group[0];
    const paired = first.pairGroup != null && group.length === 2;
    const sameModel = group.every(item => item.variant.model.id === first.variant.model.id);
    const quantity = group.reduce((total, item) => total + item.quantity, 0);
    const total = group.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);
    const description = sameModel
      ? `${first.variant.model.name}: ${group.map(item => power(Number(item.variant.power))).join(" & ")}`
      : group.map(item => `${item.variant.model.name}: ${power(Number(item.variant.power))}`).join(" & ");
    return { key, description, quantity, paired, isFree: first.isFree, total };
  });
}
